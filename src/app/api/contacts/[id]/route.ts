import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/api/response";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const contact = await prisma.contact.findUnique({
    where: { id },
    include: {
      outgoingEmails: { orderBy: { createdAt: "desc" }, take: 20 },
      statusHistory: { orderBy: { classifiedAt: "desc" }, take: 20 },
      incomingMessages: { orderBy: { receivedAt: "desc" }, take: 20 },
    },
  });
  if (!contact) return jsonError("Contact not found", 404);
  return jsonOk({ contact });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  await prisma.contact.delete({ where: { id } });
  return jsonOk({ deleted: true });
}
