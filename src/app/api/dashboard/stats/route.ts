import { ApplicationStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { jsonOk } from "@/lib/api/response";
import { getGmailAuthStatus } from "@/lib/gmail/oauth";

export async function GET() {
  const contactedWhere = { outgoingEmails: { some: { sendStatus: "SENT" as const } } };

  const [
    companiesContacted,
    emailsSent,
    bounces,
    replies,
    interview,
    offers,
    accepted,
    rejected,
    awaiting,
    needsReview,
  ] = await Promise.all([
    prisma.contact.count({ where: contactedWhere }),
    prisma.outgoingEmail.count({ where: { sendStatus: "SENT" } }),
    prisma.bounceEvent.count(),
    prisma.incomingMessage.count({
      where: { messageType: "REPLY", contactId: { not: null } },
    }),
    prisma.contact.count({
      where: { applicationStatus: ApplicationStatus.INTERVIEW_REQUESTED },
    }),
    prisma.contact.count({
      where: { applicationStatus: ApplicationStatus.OFFER_RECEIVED },
    }),
    prisma.contact.count({ where: { applicationStatus: ApplicationStatus.ACCEPTED } }),
    prisma.contact.count({ where: { applicationStatus: ApplicationStatus.REJECTED } }),
    prisma.contact.count({
      where: {
        ...contactedWhere,
        applicationStatus: ApplicationStatus.AWAITING_RESPONSE,
      },
    }),
    prisma.contact.count({
      where: { applicationStatus: ApplicationStatus.NEEDS_REVIEW },
    }),
  ]);

  const checkpoint = await prisma.processingCheckpoint.findUnique({
    where: { key: "gmail_inbox_sync" },
  });
  const gmail = await getGmailAuthStatus();

  return jsonOk({
    companiesContacted,
    emailsSent,
    bounces,
    replies,
    interview,
    offers,
    accepted,
    rejected,
    awaiting,
    needsReview,
    lastSyncAt: checkpoint?.lastSuccessAt?.toISOString() ?? null,
    lastSyncError: checkpoint?.lastError ?? null,
    gmailConnected: gmail.connected,
    gmailEmail: gmail.connected ? gmail.email : null,
  });
}
