import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/api/response";
import { z } from "zod";

const schema = z.object({
  status: z.enum([
    "AWAITING_RESPONSE",
    "ACKNOWLEDGED",
    "IN_PROGRESS",
    "INTERVIEW_REQUESTED",
    "OFFER_RECEIVED",
    "ACCEPTED",
    "REJECTED",
    "ACTION_REQUIRED",
    "NEEDS_REVIEW",
  ]),
  notes: z.string().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = schema.safeParse(await request.json());
  if (!body.success) return jsonError(body.error.message);

  const contact = await prisma.contact.findUnique({ where: { id } });
  if (!contact) return jsonError("Contact not found", 404);

  await prisma.$transaction([
    prisma.applicationStatusHistory.create({
      data: {
        contactId: id,
        status: body.data.status,
        previousStatus: contact.applicationStatus,
        isManual: true,
        needsReview: false,
        notes: body.data.notes,
      },
    }),
    prisma.contact.update({
      where: { id },
      data: {
        applicationStatus: body.data.status,
        statusLockedManual: true,
      },
    }),
  ]);

  return jsonOk({ ok: true });
}
