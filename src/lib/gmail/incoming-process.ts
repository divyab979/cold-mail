import { prisma } from "@/lib/db";
import {
  resolveStatusFromClassification,
  shouldApplyAutomaticStatus,
} from "@/lib/classification/apply";
import { classifyReplyText, isAutoReply, isLikelyBounce } from "@/lib/classification/rules";
import type { IncomingMatchOutcome, IncomingMatchResult, SentEmailRecord } from "./reply-matching";
import { matchIncomingToSentEmail } from "./reply-matching";

export type ParsedGmailMessage = {
  gmailMessageId: string;
  threadId?: string;
  from: string;
  to: string;
  subject: string;
  inReplyTo: string;
  referencesHeader: string;
  bodyText: string;
  snippet?: string | null;
  receivedAt: Date;
  labelIds?: string[];
  autoSubmitted?: string;
  precedence?: string;
};

export type ProcessStats = {
  matched: number;
  saved: number;
  classified: number;
  bounces: number;
  autoReplies: number;
  ambiguous: number;
  flaggedReview: number;
  classificationFailed: number;
  applicationsUpdated: number;
};

export async function processParsedIncomingMessage(
  parsed: ParsedGmailMessage,
  context: {
    sentEmails: SentEmailRecord[];
    fromEmailNormalized: string;
    skipOwn: boolean;
  }
): Promise<{
  action:
    | "duplicate"
    | "skipped_unrelated"
    | "skipped_own"
    | "saved_bounce"
    | "saved_auto_reply"
    | "saved_reply"
    | "saved_review"
    | "error";
  statsDelta: Partial<ProcessStats>;
  error?: string;
}> {
  const empty: Partial<ProcessStats> = {};

  const existing = await prisma.incomingMessage.findUnique({
    where: { gmailMessageId: parsed.gmailMessageId },
  });

  if (existing) {
    const hasHistory = await prisma.applicationStatusHistory.findFirst({
      where: { incomingMessageId: existing.id },
    });
    if (hasHistory && !existing.classificationError) {
      return { action: "duplicate", statsDelta: empty };
    }
    if (
      existing.outgoingEmailId &&
      (existing.classificationError || (existing.messageType === "REPLY" && !hasHistory))
    ) {
      const outgoing = await prisma.outgoingEmail.findUnique({
        where: { id: existing.outgoingEmailId },
        include: { contact: true },
      });
      if (outgoing) {
        const classified = await classifyAndPersist(existing.id, outgoing, parsed, {
          outgoingEmailId: outgoing.id,
          contactId: outgoing.contactId,
          matchType: "sender_application_reply",
          ambiguous: existing.requiresReview,
          suppressStatusUpdate: existing.requiresReview,
          matchReason: "classification_retry",
        });
        if (classified.ok) {
          await prisma.incomingMessage.update({
            where: { id: existing.id },
            data: { classificationError: null },
          });
        }
        return {
          action: classified.ok ? "saved_reply" : "error",
          statsDelta: {
            classified: classified.ok ? 1 : 0,
            classificationFailed: classified.ok ? 0 : 1,
            applicationsUpdated: classified.updated ? 1 : 0,
          },
          error: classified.error,
        };
      }
    }
    return { action: "duplicate", statsDelta: empty };
  }

  if (context.skipOwn) {
    return { action: "skipped_own", statsDelta: empty };
  }

  const bounce = isLikelyBounce(`${parsed.subject}\n${parsed.bodyText}`, parsed.from);

  const outcome: IncomingMatchOutcome = matchIncomingToSentEmail({
    sentEmails: context.sentEmails,
    threadId: parsed.threadId,
    inReplyTo: parsed.inReplyTo,
    references: parsed.referencesHeader,
    fromEmailNormalized: context.fromEmailNormalized,
    subject: parsed.subject,
    body: parsed.bodyText,
    receivedAt: parsed.receivedAt,
  });

  if (outcome.kind === "none") {
    return { action: "skipped_unrelated", statsDelta: empty };
  }

  if (outcome.kind === "review") {
    try {
      await prisma.incomingMessage.create({
        data: {
          gmailMessageId: parsed.gmailMessageId,
          gmailThreadId: parsed.threadId,
          fromAddress: parsed.from,
          toAddress: parsed.to,
          subject: parsed.subject,
          snippet: parsed.snippet ?? null,
          bodyText: parsed.bodyText,
          inReplyTo: parsed.inReplyTo || null,
          referencesHeader: parsed.referencesHeader || null,
          receivedAt: parsed.receivedAt,
          messageType: "OTHER",
          contactId: outcome.contactId,
          requiresReview: true,
          matchNotes: outcome.reason,
        },
      });
      return {
        action: "saved_review",
        statsDelta: { flaggedReview: 1, saved: 1 },
      };
    } catch (err) {
      return {
        action: "error",
        statsDelta: empty,
        error: err instanceof Error ? err.message : "Failed to save review message",
      };
    }
  }

  const match = outcome.match;
  const outgoing = await prisma.outgoingEmail.findUnique({
    where: { id: match.outgoingEmailId },
    include: { contact: true },
  });
  if (!outgoing) {
    return { action: "skipped_unrelated", statsDelta: empty };
  }

  const autoReply =
    !bounce &&
    isAutoReply(parsed.bodyText, {
      subject: parsed.subject,
      autoSubmitted: parsed.autoSubmitted,
      precedence: parsed.precedence,
    });

  const messageType = bounce ? "BOUNCE" : autoReply ? "OTHER" : "REPLY";

  try {
    const incoming = await prisma.incomingMessage.create({
      data: {
        gmailMessageId: parsed.gmailMessageId,
        gmailThreadId: parsed.threadId,
        fromAddress: parsed.from,
        toAddress: parsed.to,
        subject: parsed.subject,
        snippet: parsed.snippet ?? null,
        bodyText: parsed.bodyText,
        inReplyTo: parsed.inReplyTo || null,
        referencesHeader: parsed.referencesHeader || null,
        receivedAt: parsed.receivedAt,
        messageType,
        outgoingEmailId: outgoing.id,
        contactId: outgoing.contactId,
        requiresReview: match.suppressStatusUpdate,
        matchNotes: match.matchReason,
      },
    });

    const statsDelta: Partial<ProcessStats> = {
      matched: 1,
      saved: 1,
      ambiguous: match.ambiguous || match.suppressStatusUpdate ? 1 : 0,
    };

    if (bounce) {
      await prisma.bounceEvent.create({
        data: {
          incomingMessageId: incoming.id,
          outgoingEmailId: outgoing.id,
          isConfirmed: true,
        },
      });
      await prisma.outgoingEmail.update({
        where: { id: outgoing.id },
        data: { deliveryStatus: "BOUNCE_DETECTED" },
      });
      return { action: "saved_bounce", statsDelta: { ...statsDelta, bounces: 1 } };
    }

    if (autoReply) {
      return { action: "saved_auto_reply", statsDelta: { ...statsDelta, autoReplies: 1 } };
    }

    await prisma.outgoingEmail.update({
      where: { id: outgoing.id },
      data: { deliveryStatus: "REPLY_RECEIVED" },
    });

    const classified = await classifyAndPersist(incoming.id, outgoing, parsed, match);
    if (!classified.ok) {
      await prisma.incomingMessage.update({
        where: { id: incoming.id },
        data: { classificationError: classified.error ?? "classification_failed" },
      });
    }
    return {
      action: classified.ok ? "saved_reply" : "error",
      statsDelta: {
        ...statsDelta,
        classified: classified.ok ? 1 : 0,
        classificationFailed: classified.ok ? 0 : 1,
        applicationsUpdated: classified.updated ? 1 : 0,
      },
      error: classified.error,
    };
  } catch (err) {
    return {
      action: "error",
      statsDelta: empty,
      error: err instanceof Error ? err.message : "Failed to save incoming message",
    };
  }
}

async function classifyAndPersist(
  incomingMessageId: string,
  outgoing: {
    id: string;
    contactId: string;
    subject: string;
    body: string;
    contact: {
      id: string;
      applicationStatus: import("@prisma/client").ApplicationStatus;
      statusLockedManual: boolean;
    };
  },
  parsed: ParsedGmailMessage,
  match: IncomingMatchResult
): Promise<{ ok: boolean; updated: boolean; error?: string }> {
  const existingClassification = await prisma.applicationStatusHistory.findFirst({
    where: { incomingMessageId },
  });
  if (existingClassification) return { ok: true, updated: false };

  try {
    const classification = classifyReplyText(
      `${parsed.subject}\n${parsed.bodyText}`,
      {
        priorOutreachSubject: outgoing.subject,
        priorOutreachBody: outgoing.body.slice(0, 500),
      }
    );
    let nextStatus = resolveStatusFromClassification(classification);
    if (match.suppressStatusUpdate || match.ambiguous) {
      if (nextStatus && nextStatus !== "NEEDS_REVIEW") {
        nextStatus = "NEEDS_REVIEW";
      }
      if (!nextStatus) nextStatus = "NEEDS_REVIEW";
    }

    const contact = outgoing.contact;
    const suppressApplicationUpdate =
      match.suppressStatusUpdate || match.ambiguous || contact.statusLockedManual;

    if (!nextStatus) {
      if (!suppressApplicationUpdate) {
        await prisma.contact.update({
          where: { id: contact.id },
          data: { lastIncomingAt: parsed.receivedAt },
        });
      }
      return { ok: true, updated: false };
    }

    await prisma.applicationStatusHistory.create({
      data: {
        contactId: contact.id,
        status: nextStatus,
        previousStatus: contact.applicationStatus,
        incomingMessageId,
        confidence: classification.confidence,
        needsReview: nextStatus === "NEEDS_REVIEW" || classification.needsReview,
        notes: `${match.matchReason}. ${classification.reason}`,
        isManual: false,
      },
    });

    let updated = false;
    if (
      !suppressApplicationUpdate &&
      shouldApplyAutomaticStatus(contact.applicationStatus, nextStatus, {
        statusLockedManual: contact.statusLockedManual,
      })
    ) {
      await prisma.contact.update({
        where: { id: contact.id },
        data: {
          applicationStatus: nextStatus,
          lastIncomingAt: parsed.receivedAt,
        },
      });
      updated = true;
    } else if (!suppressApplicationUpdate) {
      await prisma.contact.update({
        where: { id: contact.id },
        data: { lastIncomingAt: parsed.receivedAt },
      });
    }
    return { ok: true, updated };
  } catch (err) {
    return {
      ok: false,
      updated: false,
      error: err instanceof Error ? err.message : "Classification failed",
    };
  }
}
