import { prisma } from "@/lib/db";
import { buildRawMimeMessage, mimeIncludesPdfAttachment } from "@/lib/email/mime";
import { getGmailClient, getGmailAuthStatus } from "./oauth";
import { fetchRfc822MessageId } from "./fetch-sent-metadata";

export type SendResult =
  | { ok: true; gmailMessageId: string; gmailThreadId?: string; rfc822MessageId?: string }
  | { ok: false; error: string; uncertain?: boolean };

function base64UrlEncode(raw: string): string {
  return Buffer.from(raw)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function sendViaGmail(input: {
  to: string;
  subject: string;
  body: string;
  resumePath?: string;
  resumeFilename?: string;
}): Promise<SendResult> {
  if (process.env.NODE_ENV === "test" || process.env.VITEST === "true") {
    return { ok: false, error: "Sending disabled during tests." };
  }

  const status = await getGmailAuthStatus();
  if (!status.connected || !status.email) {
    return { ok: false, error: "Gmail not connected." };
  }

  const rawMime = await buildRawMimeMessage({
    from: status.email,
    to: input.to,
    subject: input.subject,
    text: input.body,
    resumePath: input.resumePath,
    resumeFilename: input.resumeFilename,
  });

  if (input.resumePath && input.resumeFilename) {
    if (!mimeIncludesPdfAttachment(rawMime, input.resumeFilename)) {
      return { ok: false, error: "Resume attachment missing from MIME message." };
    }
  }

  try {
    const gmail = await getGmailClient();
    const res = await gmail.users.messages.send({
      userId: "me",
      requestBody: { raw: base64UrlEncode(rawMime) },
    });
    const id = res.data.id;
    if (!id) {
      return { ok: false, error: "Gmail API returned no message id.", uncertain: true };
    }
    let rfc822MessageId: string | undefined;
    try {
      rfc822MessageId = (await fetchRfc822MessageId(gmail, id)) ?? undefined;
    } catch {
      rfc822MessageId = undefined;
    }
    return {
      ok: true,
      gmailMessageId: id,
      gmailThreadId: res.data.threadId ?? undefined,
      rfc822MessageId,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown Gmail error";
    return { ok: false, error: message };
  }
}

export async function sendTestEmail(to: string): Promise<SendResult> {
  return sendViaGmail({
    to,
    subject: "Cold Mail App — test message",
    body:
      "This is a test message from your local Cold Mail App. If you received this, Gmail sending is configured correctly.",
  });
}

export async function processBatchSend(batchId: string): Promise<void> {
  const batch = await prisma.sendingBatch.findUnique({
    where: { id: batchId },
    include: {
      outgoingEmails: {
        where: { sendStatus: { in: ["PENDING", "SENDING"] } },
        orderBy: { createdAt: "asc" },
        include: { contact: true },
      },
    },
  });

  if (!batch) return;
  if (batch.status !== "APPROVED" && batch.status !== "SENDING") return;

  await prisma.sendingBatch.update({
    where: { id: batchId },
    data: { status: "SENDING", sendStartedAt: batch.sendStartedAt ?? new Date() },
  });

  const delayMs = batch.sendDelayMs ?? Number(process.env.SEND_DELAY_MS ?? 2000);
  let sentCount = 0;

  for (const email of batch.outgoingEmails) {
    const fresh = await prisma.outgoingEmail.findUnique({ where: { id: email.id } });
    if (!fresh || fresh.sendStatus === "CANCELLED" || fresh.sendStatus === "SENT") {
      continue;
    }

    if (sentCount >= batch.sendCap) {
      await prisma.outgoingEmail.update({
        where: { id: email.id },
        data: {
          sendStatus: "SKIPPED",
          errorDetails: "Batch send cap reached.",
        },
      });
      continue;
    }

    await prisma.outgoingEmail.update({
      where: { id: email.id },
      data: { sendStatus: "SENDING" },
    });

    const result = await sendViaGmail({
      to: email.contact.hrEmail,
      subject: email.subject,
      body: email.body,
      resumePath: batch.resumePath ?? undefined,
      resumeFilename: batch.resumeFilename ?? undefined,
    });

    if (result.ok) {
      await prisma.$transaction([
        prisma.outgoingEmail.update({
          where: { id: email.id },
          data: {
            sendStatus: "SENT",
            deliveryStatus: "SENT_GMAIL_ACCEPTED",
            gmailMessageId: result.gmailMessageId,
            gmailThreadId: result.gmailThreadId,
            rfc822MessageId: result.rfc822MessageId ?? null,
            sentAt: new Date(),
            errorDetails: null,
          },
        }),
        prisma.contact.update({
          where: { id: email.contactId },
          data: { lastContactedAt: new Date() },
        }),
      ]);
      sentCount++;
    } else {
      await prisma.outgoingEmail.update({
        where: { id: email.id },
        data: {
          sendStatus: result.uncertain ? "UNCERTAIN" : "FAILED",
          deliveryStatus: "UNKNOWN",
          errorDetails: result.error,
        },
      });
    }

    await sleep(delayMs);
  }

  const counts = await prisma.outgoingEmail.groupBy({
    by: ["sendStatus"],
    where: { batchId },
    _count: true,
  });

  const pending = counts.find((c) => c.sendStatus === "PENDING" || c.sendStatus === "SENDING");
  const failed = counts.some((c) => c.sendStatus === "FAILED" || c.sendStatus === "UNCERTAIN");

  await prisma.sendingBatch.update({
    where: { id: batchId },
    data: {
      status: pending ? "SENDING" : failed ? "PARTIAL_FAILURE" : "COMPLETED",
      sendCompletedAt: pending ? null : new Date(),
    },
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
