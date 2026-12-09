import {
  extractRfc822IdsFromReferences,
  hasReplyHeaders,
  normalizeRfc822Id,
} from "./message-utils";
import {
  RELEVANCE_AUTO_MATCH,
  RELEVANCE_REVIEW_MIN,
  scoreApplicationRelevance,
} from "./application-relevance";

export type SentEmailRecord = {
  id: string;
  contactId: string;
  gmailMessageId: string | null;
  gmailThreadId: string | null;
  rfc822MessageId: string | null;
  sentAt: Date | null;
  hrEmailNormalized: string;
  subject: string;
  bodyPreview: string;
};

export type IncomingMatchResult = {
  outgoingEmailId: string;
  contactId: string;
  matchType: "thread" | "in_reply_to" | "references" | "sender_application_reply";
  ambiguous: boolean;
  suppressStatusUpdate: boolean;
  matchReason: string;
  relevanceScore?: number;
};

export type IncomingMatchOutcome =
  | { kind: "none"; reason: string }
  | { kind: "review"; reason: string; contactId: string }
  | { kind: "matched"; match: IncomingMatchResult };

export function matchIncomingToSentEmail(input: {
  sentEmails: SentEmailRecord[];
  threadId?: string | null;
  inReplyTo?: string | null;
  references?: string | null;
  fromEmailNormalized: string;
  subject?: string;
  body?: string;
  receivedAt?: Date;
}): IncomingMatchOutcome {
  const {
    sentEmails,
    threadId,
    inReplyTo,
    references,
    fromEmailNormalized,
    subject = "",
    body = "",
    receivedAt,
  } = input;
  if (sentEmails.length === 0) return { kind: "none", reason: "no_sent_records" };

  // --- Same-thread matching (preserve existing behaviour) ---
  if (threadId) {
    const inThread = sentEmails.filter((s) => s.gmailThreadId === threadId);
    if (inThread.length === 1) {
      return {
        kind: "matched",
        match: {
          outgoingEmailId: inThread[0].id,
          contactId: inThread[0].contactId,
          matchType: "thread",
          ambiguous: false,
          suppressStatusUpdate: false,
          matchReason: "gmail_thread_id",
        },
      };
    }
    if (inThread.length > 1) {
      const picked = pickLatestBefore(inThread, receivedAt);
      return {
        kind: "matched",
        match: {
          outgoingEmailId: picked.id,
          contactId: picked.contactId,
          matchType: "thread",
          ambiguous: true,
          suppressStatusUpdate: true,
          matchReason: "gmail_thread_multiple_sends",
        },
      };
    }
  }

  // --- Strong header matching (cross-thread) ---
  const refIds = [
    ...extractRfc822IdsFromReferences(inReplyTo ?? ""),
    ...extractRfc822IdsFromReferences(references ?? ""),
  ];

  for (const refId of refIds) {
    const byRfc = sentEmails.find((s) => {
      if (!s.rfc822MessageId) return false;
      const norm = normalizeRfc822Id(s.rfc822MessageId);
      return refId === norm || refId.includes(norm) || norm.includes(refId);
    });
    if (byRfc) {
      return {
        kind: "matched",
        match: {
          outgoingEmailId: byRfc.id,
          contactId: byRfc.contactId,
          matchType: inReplyTo?.toLowerCase().includes(refId) ? "in_reply_to" : "references",
          ambiguous: false,
          suppressStatusUpdate: false,
          matchReason: "rfc822_in_reply_to",
        },
      };
    }
    const byGmail = sentEmails.find((s) => s.gmailMessageId && refId === s.gmailMessageId);
    if (byGmail) {
      return {
        kind: "matched",
        match: {
          outgoingEmailId: byGmail.id,
          contactId: byGmail.contactId,
          matchType: "references",
          ambiguous: false,
          suppressStatusUpdate: false,
          matchReason: "gmail_message_id_in_references",
        },
      };
    }
  }

  return matchNewThreadByApplicationEvidence({
    sentEmails,
    fromEmailNormalized,
    subject,
    body,
    receivedAt,
    inReplyTo,
    references,
  });
}

function matchNewThreadByApplicationEvidence(input: {
  sentEmails: SentEmailRecord[];
  fromEmailNormalized: string;
  subject: string;
  body: string;
  receivedAt?: Date;
  inReplyTo?: string | null;
  references?: string | null;
}): IncomingMatchOutcome {
  const fromContact = input.sentEmails
    .filter((s) => s.hrEmailNormalized === input.fromEmailNormalized)
    .filter((s) => !input.receivedAt || !s.sentAt || s.sentAt <= input.receivedAt);

  if (fromContact.length === 0) {
    return { kind: "none", reason: "sender_not_contacted" };
  }

  const scored = fromContact.map((sent) => {
    const relevance = scoreApplicationRelevance({
      subject: input.subject,
      body: input.body,
      sentSubject: sent.subject,
      sentBodyPreview: sent.bodyPreview,
    });
    return { sent, relevance };
  });

  const unrelatedOnly = scored.every((s) => s.relevance.unrelated);
  if (unrelatedOnly) {
    return { kind: "none", reason: "unrelated_from_known_sender" };
  }

  const viable = scored
    .filter((s) => !s.relevance.unrelated && s.relevance.score >= RELEVANCE_REVIEW_MIN)
    .sort((a, b) => b.relevance.score - a.relevance.score);

  if (viable.length === 0) {
    const hasWeakReplySignal =
      hasReplyHeaders(input.inReplyTo, input.references) && APPLICATION_REPLY_SUBJECT.test(input.subject);
    if (!hasWeakReplySignal) {
      return { kind: "none", reason: "insufficient_application_evidence" };
    }
    return {
      kind: "review",
      reason: "weak_reply_signal_only",
      contactId: fromContact[0].contactId,
    };
  }

  const best = viable[0];
  const second = viable[1];
  if (second && best.relevance.score - second.relevance.score < 0.12) {
    return {
      kind: "review",
      reason: "ambiguous_multiple_outreach",
      contactId: best.sent.contactId,
    };
  }

  if (best.relevance.score < RELEVANCE_AUTO_MATCH) {
    return {
      kind: "review",
      reason: `borderline_relevance_${best.relevance.score.toFixed(2)}`,
      contactId: best.sent.contactId,
    };
  }

  return {
    kind: "matched",
    match: {
      outgoingEmailId: best.sent.id,
      contactId: best.sent.contactId,
      matchType: "sender_application_reply",
      ambiguous: false,
      suppressStatusUpdate: false,
      matchReason: viable[0].relevance.reasons.join(","),
      relevanceScore: best.relevance.score,
    },
  };
}

const APPLICATION_REPLY_SUBJECT =
  /\b(re|fwd|fw)\s*:/i;

function pickLatestBefore(records: SentEmailRecord[], receivedAt?: Date): SentEmailRecord {
  const sorted = [...records].sort(
    (a, b) => (b.sentAt?.getTime() ?? 0) - (a.sentAt?.getTime() ?? 0)
  );
  if (!receivedAt) return sorted[0];
  const before = sorted.filter((s) => !s.sentAt || s.sentAt <= receivedAt);
  return before[0] ?? sorted[0];
}
