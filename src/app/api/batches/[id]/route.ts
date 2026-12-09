import { getBatchSummary } from "@/lib/batch/service";
import { jsonError, jsonOk } from "@/lib/api/response";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const summary = await getBatchSummary(id);
  if (!summary) return jsonError("Batch not found", 404);
  return jsonOk(summary);
}
