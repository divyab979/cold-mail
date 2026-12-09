import { prisma } from "@/lib/db";
import { validateBatchForApproval } from "@/lib/batch/service";
import { jsonError, jsonOk } from "@/lib/api/response";
import { z } from "zod";

const schema = z.object({
  confirmText: z.literal("SEND BATCH"),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) {
    return jsonError('Type "SEND BATCH" to approve sending.');
  }

  const batch = await prisma.sendingBatch.findUnique({ where: { id } });
  if (!batch) return jsonError("Batch not found", 404);
  if (batch.status === "SENDING" || batch.status === "COMPLETED") {
    return jsonError("Batch already sent or in progress.");
  }

  const validation = await validateBatchForApproval(id);
  if (!validation.ok) {
    return jsonError(
      `${validation.invalidCount} message(s) still have unresolved placeholders.`
    );
  }

  const updated = await prisma.sendingBatch.update({
    where: { id },
    data: { status: "APPROVED", approvedAt: new Date() },
  });

  return jsonOk({ batch: updated });
}
