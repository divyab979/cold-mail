import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/api/response";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const batch = await prisma.sendingBatch.findUnique({ where: { id } });
  if (!batch) return jsonError("Batch not found", 404);

  await prisma.$transaction([
    prisma.outgoingEmail.updateMany({
      where: { batchId: id, sendStatus: { in: ["PENDING", "SENDING"] } },
      data: { sendStatus: "CANCELLED" },
    }),
    prisma.sendingBatch.update({
      where: { id },
      data: { status: "CANCELLED" },
    }),
  ]);

  return jsonOk({ cancelled: true });
}
