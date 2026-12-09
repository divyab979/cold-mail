import { prisma } from "@/lib/db";
import { canApproveRendered } from "@/lib/email/template";
import { jsonError, jsonOk } from "@/lib/api/response";
import { z } from "zod";

const schema = z.object({
  subject: z.string().min(1).optional(),
  body: z.string().min(1).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return jsonError(parsed.error.message);

  const existing = await prisma.outgoingEmail.findUnique({ where: { id } });
  if (!existing) return jsonError("Message not found", 404);
  if (existing.sendStatus === "SENT") {
    return jsonError("Cannot edit a message that has already been sent.");
  }

  const subject = parsed.data.subject ?? existing.subject;
  const body = parsed.data.body ?? existing.body;
  if (!canApproveRendered(subject, body)) {
    return jsonError("Edited message still contains unresolved placeholders.");
  }

  const updated = await prisma.outgoingEmail.update({
    where: { id },
    data: { subject, body },
  });

  return jsonOk({ email: updated });
}
