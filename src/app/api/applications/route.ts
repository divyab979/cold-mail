import { prisma } from "@/lib/db";
import { jsonOk } from "@/lib/api/response";
import type { ApplicationStatus, Prisma } from "@prisma/client";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim();
  const status = searchParams.get("status") as ApplicationStatus | null;
  const sort = searchParams.get("sort") ?? "lastActivity";

  const where: Prisma.ContactWhereInput = {
    outgoingEmails: { some: { sendStatus: "SENT" } },
    AND: [
      q
        ? {
            OR: [
              { companyName: { contains: q } },
              { hrEmail: { contains: q } },
              { hrName: { contains: q } },
            ],
          }
        : {},
      status ? { applicationStatus: status } : {},
    ],
  };

  const contacts = await prisma.contact.findMany({
    where,
    include: {
      outgoingEmails: {
        where: { sendStatus: "SENT" },
        orderBy: { sentAt: "asc" },
      },
      incomingMessages: {
        where: { messageType: "REPLY" },
        orderBy: { receivedAt: "desc" },
        take: 1,
      },
    },
  });

  const rows = contacts.map((c) => {
    const sent = c.outgoingEmails;
    const firstSent = sent[0];
    const lastSent = sent[sent.length - 1];
    const lastReply = c.incomingMessages[0];
    const lastActivity = c.lastIncomingAt ?? lastSent?.sentAt ?? c.lastContactedAt ?? c.updatedAt;
    return {
      id: c.id,
      companyName: c.companyName,
      hrName: c.hrName,
      hrEmail: c.hrEmail,
      applicationStatus: c.applicationStatus,
      statusLockedManual: c.statusLockedManual,
      firstContactedAt: firstSent?.sentAt ?? c.lastContactedAt,
      lastActivityAt: lastActivity,
      latestSummary: lastReply?.snippet ?? lastReply?.subject ?? lastSent?.subject ?? null,
      hasHumanReply: c.incomingMessages.length > 0,
    };
  });

  rows.sort((a, b) => {
    if (sort === "contacted") {
      return (b.firstContactedAt?.getTime() ?? 0) - (a.firstContactedAt?.getTime() ?? 0);
    }
    return (b.lastActivityAt?.getTime() ?? 0) - (a.lastActivityAt?.getTime() ?? 0);
  });

  return jsonOk({ applications: rows });
}
