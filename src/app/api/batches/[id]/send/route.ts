import { prisma } from "@/lib/db";
import { processBatchSend } from "@/lib/gmail/send";
import { jsonError, jsonOk } from "@/lib/api/response";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const batch = await prisma.sendingBatch.findUnique({ where: { id } });
  if (!batch) return jsonError("Batch not found", 404);
  if (batch.status !== "APPROVED" && batch.status !== "SENDING") {
    return jsonError("Batch must be approved before sending.");
  }

  void processBatchSend(id);
  return jsonOk({ started: true });
}
