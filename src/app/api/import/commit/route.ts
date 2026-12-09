import { jsonError, jsonOk } from "@/lib/api/response";
import { importContactsWithStrategy } from "@/lib/batch/service";
import { mapRows, parseSpreadsheetBuffer, type ContactField } from "@/lib/import/spreadsheet";
import { z } from "zod";

const schema = z.object({
  mapping: z.record(z.string(), z.string().nullable()),
  strategy: z.enum(["skip", "update", "import_all"]),
  skipRowIndices: z.array(z.number()).optional(),
});

export async function POST(request: Request) {
  const form = await request.formData();
  const file = form.get("file");
  const payloadRaw = form.get("payload");
  if (!(file instanceof File) || typeof payloadRaw !== "string") {
    return jsonError("Missing file or payload.");
  }

  const payload = schema.safeParse(JSON.parse(payloadRaw));
  if (!payload.success) return jsonError(payload.error.message);

  const buffer = Buffer.from(await file.arrayBuffer());
  const preview = parseSpreadsheetBuffer(buffer, file.name);
  const mapping = payload.data.mapping as Record<ContactField, string | null>;
  const { mapped, issues } = mapRows(preview.rows, mapping);
  const skip = new Set(payload.data.skipRowIndices ?? []);

  const valid = mapped.filter((row) => {
    if (skip.has(row.rowIndex)) return false;
    const rowErrors = issues.filter(
      (i) => i.rowIndex === row.rowIndex && i.severity === "error"
    );
    return rowErrors.length === 0;
  });

  const result = await importContactsWithStrategy(
    valid.map((r) => ({
      companyName: r.companyName,
      hrEmail: r.hrEmail,
      hrName: r.hrName,
      notes: r.notes,
    })),
    payload.data.strategy
  );

  const invalidCount = issues.filter((i) => i.severity === "error").length;

  return jsonOk({
    summary: {
      ...result,
      invalidCount,
      skippedRows: skip.size,
      attempted: valid.length,
    },
  });
}
