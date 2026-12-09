import type { ApplicationStatus } from "@prisma/client";

export type ClassificationResult = {
  status: ApplicationStatus | null;
  confidence: number;
  needsReview: boolean;
  reason: string;
};

const COMPANY_OFFER =
  /\b(pleased to offer|extend an offer|offer you the (position|role|internship)|we would like to offer|formal offer|job offer)\b/i;
const APPLICANT_ACCEPTS =
  /\b(i accept|i'm accepting|i am accepting|happy to accept|accept the offer|accept your offer)\b/i;
const REJECTION =
  /\b(unfortunately|regret to inform|not (be )?moving forward|will not proceed|decline your application|other candidates|not selected)\b/i;
const INTERVIEW =
  /\b(interview|speak with you|schedule a call|availability for (a )?meeting|zoom|teams meeting|screening)\b/i;
const ACTION_REQUIRED =
  /\b(please send|could you provide|updated resume|additional documents|fill out|complete the form|share your cv)\b/i;
const IN_PROGRESS =
  /\b(reviewing your (profile|application|resume)|under review|in our pipeline|shortlist|being reviewed)\b/i;
const ACKNOWLEDGED =
  /\b(received your (email|application|resume)|thank you for (applying|reaching out)|we got your|will get back to you|get back to you soon)\b/i;

export function classifyReplyText(
  text: string,
  context?: { priorOutreachSubject?: string; priorOutreachBody?: string }
): ClassificationResult {
  const contextBlock = context?.priorOutreachSubject
    ? `\nPrior outreach subject: ${context.priorOutreachSubject}\n`
    : "";
  const normalized = `${contextBlock}${text}`.replace(/\s+/g, " ").trim();
  if (!normalized) {
    return {
      status: null,
      confidence: 0,
      needsReview: true,
      reason: "Empty message.",
    };
  }

  if (/\b(mail delivery failed|undeliverable|address not found|550[- ]|bounce)\b/i.test(normalized)) {
    return {
      status: null,
      confidence: 0,
      needsReview: true,
      reason: "Delivery notification, not a human reply.",
    };
  }

  const hasOffer = COMPANY_OFFER.test(normalized);
  const hasAccept = APPLICANT_ACCEPTS.test(normalized);
  const hasReject = REJECTION.test(normalized);
  const hasInterview = INTERVIEW.test(normalized);
  const hasAction = ACTION_REQUIRED.test(normalized);
  const hasProgress = IN_PROGRESS.test(normalized);
  const hasAck = ACKNOWLEDGED.test(normalized);

  if (
    (hasOffer && hasReject) ||
    (hasOffer && hasAccept) ||
    (hasInterview && hasReject) ||
    (hasReject && hasAccept)
  ) {
    return {
      status: null,
      confidence: 0.4,
      needsReview: true,
      reason: "Contradictory outcomes in one message.",
    };
  }

  if (hasAccept && !hasOffer) {
    return {
      status: "ACCEPTED",
      confidence: 0.85,
      needsReview: false,
      reason: "Applicant acceptance language detected.",
    };
  }

  if (hasOffer) {
    if (hasAccept) {
      return {
        status: null,
        confidence: 0.45,
        needsReview: true,
        reason: "Both offer and acceptance language present.",
      };
    }
    return {
      status: "OFFER_RECEIVED",
      confidence: 0.88,
      needsReview: false,
      reason: "Company offer language detected.",
    };
  }

  if (hasReject) {
    return {
      status: "REJECTED",
      confidence: 0.82,
      needsReview: /\bhowever|although\b/i.test(normalized),
      reason: "Rejection language detected.",
    };
  }

  if (hasInterview) {
    return {
      status: "INTERVIEW_REQUESTED",
      confidence: 0.78,
      needsReview: false,
      reason: "Interview or screening requested.",
    };
  }

  if (hasAction) {
    return {
      status: "ACTION_REQUIRED",
      confidence: 0.72,
      needsReview: false,
      reason: "Recipient requested documents or action.",
    };
  }

  if (hasProgress) {
    return {
      status: "IN_PROGRESS",
      confidence: 0.68,
      needsReview: false,
      reason: "Application under review.",
    };
  }

  if (hasAck) {
    return {
      status: "ACKNOWLEDGED",
      confidence: 0.62,
      needsReview: /\boffer\b/i.test(normalized),
      reason: "Receipt acknowledged.",
    };
  }

  return {
    status: null,
    confidence: 0,
    needsReview: true,
    reason: "No confident rule match.",
  };
}

export function isAutoReply(
  text: string,
  headers: { subject?: string; autoSubmitted?: string; precedence?: string }
): boolean {
  const auto = (headers.autoSubmitted ?? "").toLowerCase();
  if (auto.includes("auto-replied") || auto.includes("auto-generated")) return true;
  const prec = (headers.precedence ?? "").toLowerCase();
  if (prec === "bulk" || prec === "junk") return false;
  if (/\b(out of office|automatic reply|auto.?reply|away from (the )?office|on vacation)\b/i.test(text)) {
    return true;
  }
  if (/\b(out of office|automatic reply)\b/i.test(headers.subject ?? "")) return true;
  return false;
}

export function isLikelyBounce(text: string, fromAddress: string): boolean {
  const from = fromAddress.toLowerCase();
  if (
    from.includes("mailer-daemon") ||
    from.includes("postmaster") ||
    from.includes("mail-daemon")
  ) {
    return true;
  }
  return /\b(undeliverable|delivery status notification|mail delivery failed|failure notice|550[- ])/i.test(
    text
  );
}
