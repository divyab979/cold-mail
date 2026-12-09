import { prisma } from "@/lib/db";
import { normalizeEmail } from "@/lib/email/normalize";
import { canApproveRendered, renderTemplate } from "@/lib/email/template";
import type { Contact } from "@prisma/client";
import crypto from "crypto";

export async function createBatchFromContacts(input: {
  name?: string;
  subject: string;
  body: string;
  templateId?: string;
  contactIds: string[];
  resumeFilename?: string;
  resumePath?: string;
  sendCap?: number;
}) {
  const contacts = await prisma.contact.findMany({
    where: { id: { in: input.contactIds } },
  });

  const batch = await prisma.sendingBatch.create({
    data: {
      name: input.name,
      status: "READY_FOR_REVIEW",
      templateId: input.templateId,
      subjectSnapshot: input.subject,
      bodySnapshot: input.body,
      resumeFilename: input.resumeFilename,
      resumePath: input.resumePath,
      sendCap: input.sendCap ?? Number(process.env.DEFAULT_SEND_CAP ?? 50),
      sendDelayMs: Number(process.env.SEND_DELAY_MS ?? 2000),
    },
  });

  for (const contact of contacts) {
    const subject = renderForContact(input.subject, contact).rendered;
    const body = renderForContact(input.body, contact).rendered;
    const idempotencyKey = `${batch.id}:${contact.id}:${crypto
      .createHash("sha256")
      .update(subject + body)
      .digest("hex")
      .slice(0, 16)}`;

    await prisma.outgoingEmail.create({
      data: {
        batchId: batch.id,
        contactId: contact.id,
        subject,
        body,
        idempotencyKey,
      },
    });
  }

  return batch;
}

function renderForContact(template: string, contact: Contact) {
  return renderTemplate(template, {
    hrName: contact.hrName,
    companyName: contact.companyName,
  });
}

export async function validateBatchForApproval(batchId: string) {
  const emails = await prisma.outgoingEmail.findMany({
    where: { batchId },
    include: { contact: true },
  });

  const invalid = emails.filter(
    (e) => !canApproveRendered(e.subject, e.body)
  );

  return {
    ok: invalid.length === 0,
    invalidCount: invalid.length,
    total: emails.length,
  };
}

export async function getBatchSummary(batchId: string) {
  const batch = await prisma.sendingBatch.findUnique({
    where: { id: batchId },
    include: {
      outgoingEmails: { include: { contact: true } },
    },
  });
  if (!batch) return null;

  const byStatus = batch.outgoingEmails.reduce<Record<string, number>>((acc, e) => {
    acc[e.sendStatus] = (acc[e.sendStatus] ?? 0) + 1;
    return acc;
  }, {});

  const unresolved = batch.outgoingEmails.filter(
    (e) => !canApproveRendered(e.subject, e.body)
  ).length;

  return { batch, byStatus, unresolved };
}

export async function importContactsWithStrategy(
  rows: Array<{
    companyName: string;
    hrEmail: string;
    hrName?: string;
    notes?: string;
  }>,
  strategy: "skip" | "update" | "import_all"
) {
  let imported = 0;
  let skipped = 0;
  let updated = 0;

  for (const row of rows) {
    const normalized = normalizeEmail(row.hrEmail);
    const existing = await prisma.contact.findUnique({
      where: { hrEmailNormalized: normalized },
    });

    if (existing) {
      if (strategy === "skip") {
        skipped++;
        continue;
      }
      if (strategy === "update") {
        await prisma.contact.update({
          where: { id: existing.id },
          data: {
            companyName: row.companyName,
            hrEmail: row.hrEmail.trim(),
            hrName: row.hrName,
            notes: row.notes,
          },
        });
        updated++;
        continue;
      }
    }

    if (!existing || strategy === "import_all") {
      if (existing && strategy === "import_all") {
        skipped++;
        continue;
      }
      await prisma.contact.create({
        data: {
          companyName: row.companyName,
          hrEmail: row.hrEmail.trim(),
          hrEmailNormalized: normalized,
          hrName: row.hrName,
          notes: row.notes,
        },
      });
      imported++;
    }
  }

  return { imported, skipped, updated };
}
