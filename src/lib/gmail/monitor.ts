import { prisma } from "@/lib/db";
import { getGmailClient, getGmailAuthStatus } from "./oauth";
import { normalizeEmail } from "@/lib/email/normalize";
import type { SentEmailRecord } from "./reply-matching";
import {
  buildGmailAfterQuery,
  extractHeader,
  checkpointToInternalMs,
  internalDateToCheckpoint,
  parseFromAddress,
  shouldSkipAsOwnMessage,
} from "./message-utils";
import { processParsedIncomingMessage, type ProcessStats } from "./incoming-process";

const CHECKPOINT_KEY = "gmail_inbox_sync";

export type SyncSummary = {
  fetchedFromGmail: number;
  examined: number;
  duplicatesSkipped: number;
  ignoredUnrelated: number;
  skippedOwn: number;
  matched: number;
  saved: number;
  bounces: number;
  autoReplies: number;
  ambiguous: number;
  flaggedReview: number;
  classified: number;
  classificationFailed: number;
  applicationsUpdated: number;
  errors: string[];
  processed: number;
  skipped: number;
  error?: string;
};

function decodeBody(data?: string | null): string {
  if (!data) return "";
  const normalized = data.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(normalized, "base64").toString("utf8");
}

function extractTextFromPayload(payload: {
  mimeType?: string | null;
  body?: { data?: string | null };
  parts?: Array<{ mimeType?: string | null; body?: { data?: string | null } }>;
}): string {
  if (payload.mimeType === "text/plain" && payload.body?.data) {
    return decodeBody(payload.body.data);
  }
  for (const part of payload.parts ?? []) {
    const text = extractTextFromPayload(part);
    if (text) return text;
  }
  return "";
}

async function loadSentEmailRecords(): Promise<SentEmailRecord[]> {
  const rows = await prisma.outgoingEmail.findMany({
    where: { sendStatus: "SENT" },
    include: { contact: true },
  });
  return rows.map((r) => ({
    id: r.id,
    contactId: r.contactId,
    gmailMessageId: r.gmailMessageId,
    gmailThreadId: r.gmailThreadId,
    rfc822MessageId: r.rfc822MessageId,
    sentAt: r.sentAt,
    hrEmailNormalized: r.contact.hrEmailNormalized,
    subject: r.subject,
    bodyPreview: r.body.slice(0, 500),
  }));
}

function emptyStats(): ProcessStats {
  return {
    matched: 0,
    saved: 0,
    classified: 0,
    bounces: 0,
    autoReplies: 0,
    ambiguous: 0,
    flaggedReview: 0,
    classificationFailed: 0,
    applicationsUpdated: 0,
  };
}

function mergeStats(into: ProcessStats, delta: Partial<ProcessStats>) {
  for (const key of Object.keys(into) as (keyof ProcessStats)[]) {
    into[key] += delta[key] ?? 0;
  }
}

type GmailMessageRef = { id: string; threadId?: string | null };

export async function syncGmailInbox(): Promise<SyncSummary> {
  const summary: SyncSummary = {
    fetchedFromGmail: 0,
    examined: 0,
    duplicatesSkipped: 0,
    ignoredUnrelated: 0,
    skippedOwn: 0,
    matched: 0,
    saved: 0,
    bounces: 0,
    autoReplies: 0,
    ambiguous: 0,
    flaggedReview: 0,
    classified: 0,
    classificationFailed: 0,
    applicationsUpdated: 0,
    errors: [],
    processed: 0,
    skipped: 0,
  };

  const checkpoint = await prisma.processingCheckpoint.findUnique({
    where: { key: CHECKPOINT_KEY },
  });
  if (checkpoint?.isRunning) {
    return { ...summary, error: "Sync already in progress." };
  }

  await prisma.processingCheckpoint.upsert({
    where: { key: CHECKPOINT_KEY },
    create: { key: CHECKPOINT_KEY, isRunning: true, lastRunAt: new Date() },
    update: { isRunning: true, lastRunAt: new Date(), lastError: null },
  });

  const stats = emptyStats();

  try {
    const sentEmails = await loadSentEmailRecords();
    if (sentEmails.length === 0) {
      await prisma.processingCheckpoint.update({
        where: { key: CHECKPOINT_KEY },
        data: { isRunning: false, lastSuccessAt: new Date() },
      });
      return summary;
    }

    const gmail = await getGmailClient();
    const authStatus = await getGmailAuthStatus();
    const connectedEmail = authStatus.connected && authStatus.email
      ? normalizeEmail(authStatus.email)
      : null;

    const messageRefs = new Map<string, GmailMessageRef>();

    const threadIds = [...new Set(sentEmails.map((s) => s.gmailThreadId).filter(Boolean))] as string[];
    for (const threadId of threadIds) {
      try {
        const thread = await gmail.users.threads.get({
          userId: "me",
          id: threadId,
          format: "minimal",
        });
        for (const m of thread.data.messages ?? []) {
          if (m.id) messageRefs.set(m.id, { id: m.id, threadId: m.threadId ?? threadId });
        }
      } catch (err) {
        summary.errors.push(
          err instanceof Error ? `Thread ${threadId}: ${err.message}` : `Thread ${threadId} failed`
        );
      }
    }

    const query = buildGmailAfterQuery(checkpoint?.lastValue ?? null);
    let pageToken: string | undefined;
    do {
      const list = await gmail.users.messages.list({
        userId: "me",
        q: query,
        maxResults: 100,
        pageToken,
      });
      for (const m of list.data.messages ?? []) {
        if (m.id) messageRefs.set(m.id, { id: m.id, threadId: m.threadId });
      }
      pageToken = list.data.nextPageToken ?? undefined;
    } while (pageToken);

    summary.fetchedFromGmail = messageRefs.size;

    let latestInternalMs =
      checkpointToInternalMs(checkpoint?.lastValue ?? null) ?? BigInt(0);

    for (const ref of messageRefs.values()) {
      summary.examined++;

      const full = await gmail.users.messages.get({
        userId: "me",
        id: ref.id,
        format: "full",
      });

      if (full.data.internalDate) {
        const d = BigInt(full.data.internalDate);
        if (d > latestInternalMs) latestInternalMs = d;
      }

      const headers = full.data.payload?.headers ?? [];
      const from = extractHeader(headers, "From");
      const to = extractHeader(headers, "To");
      const subject = extractHeader(headers, "Subject");
      const inReplyTo = extractHeader(headers, "In-Reply-To");
      const referencesHeader = extractHeader(headers, "References");
      const autoSubmitted = extractHeader(headers, "Auto-Submitted");
      const precedence = extractHeader(headers, "Precedence");
      const threadId = full.data.threadId ?? ref.threadId ?? undefined;
      const internalDate = full.data.internalDate
        ? new Date(Number(full.data.internalDate))
        : new Date();
      const bodyText =
        extractTextFromPayload(full.data.payload ?? {}) || full.data.snippet || "";
      const fromEmail = parseFromAddress(from);
      const skipOwn = shouldSkipAsOwnMessage(
        fromEmail,
        connectedEmail,
        full.data.labelIds ?? undefined
      );

      const result = await processParsedIncomingMessage(
        {
          gmailMessageId: ref.id,
          threadId,
          from,
          to,
          subject,
          inReplyTo,
          referencesHeader,
          bodyText,
          snippet: full.data.snippet,
          receivedAt: internalDate,
          labelIds: full.data.labelIds ?? undefined,
          autoSubmitted,
          precedence,
        },
        { sentEmails, fromEmailNormalized: fromEmail, skipOwn }
      );

      switch (result.action) {
        case "duplicate":
          summary.duplicatesSkipped++;
          break;
        case "skipped_unrelated":
          summary.ignoredUnrelated++;
          summary.skipped++;
          break;
        case "skipped_own":
          summary.skippedOwn++;
          summary.skipped++;
          break;
        case "saved_bounce":
        case "saved_auto_reply":
        case "saved_review":
        case "saved_reply":
          summary.processed++;
          mergeStats(stats, result.statsDelta);
          if (result.error) summary.errors.push(result.error);
          break;
        case "error":
          summary.errors.push(result.error ?? "Unknown processing error");
          break;
      }
    }

    summary.matched = stats.matched;
    summary.saved = stats.saved;
    summary.bounces = stats.bounces;
    summary.autoReplies = stats.autoReplies;
    summary.ambiguous = stats.ambiguous;
    summary.flaggedReview = stats.flaggedReview ?? 0;
    summary.classified = stats.classified;
    summary.classificationFailed = stats.classificationFailed;
    summary.applicationsUpdated = stats.applicationsUpdated;

    const checkpointValue =
      latestInternalMs > BigInt(0)
        ? internalDateToCheckpoint(latestInternalMs.toString())
        : checkpoint?.lastValue;

    const hadErrors = summary.errors.length > 0;
    await prisma.processingCheckpoint.update({
      where: { key: CHECKPOINT_KEY },
      data: {
        isRunning: false,
        lastSuccessAt: hadErrors ? checkpoint?.lastSuccessAt : new Date(),
        lastValue: checkpointValue ?? undefined,
        lastError: hadErrors ? summary.errors.slice(0, 3).join(" | ") : null,
      },
    });

    if (hadErrors) {
      summary.error = summary.errors[0];
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Sync failed";
    summary.error = message;
    summary.errors.push(message);
    await prisma.processingCheckpoint.update({
      where: { key: CHECKPOINT_KEY },
      data: { isRunning: false, lastError: message },
    });
  }

  return summary;
}
