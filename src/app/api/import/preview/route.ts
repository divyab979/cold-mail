import { jsonError, jsonOk } from "@/lib/api/response";
import {
  findDuplicateEmailsInFile,
  mapRows,
  parseSpreadsheetBuffer,
  type ContactField,
} from "@/lib/import/spreadsheet";
import { prisma } from "@/lib/db";
import { normalizeEmail } from "@/lib/email/normalize";

export async function POST(request: Request) {
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return jsonError("Missing file upload.");

  const buffer = Buffer.from(await file.arrayBuffer());
  try {
    const preview = parseSpreadsheetBuffer(buffer, file.name);
    const mappingRaw = form.get("mapping");
    let mapping: Record<ContactField, string | null> | null = null;
    if (mappingRaw && typeof mappingRaw === "string") {
      mapping = JSON.parse(mappingRaw) as Record<ContactField, string | null>;
    }

    if (!mapping) {
      return jsonOk({
        step: "mapping",
        preview: {
          headers: preview.headers,
          rows: preview.rows.slice(0, 50),
          totalRows: preview.rows.length,
          sheetName: preview.sheetName,
        },
      });
    }

    const { mapped, issues } = mapRows(preview.rows, mapping);
    const duplicates = findDuplicateEmailsInFile(mapped);
    const duplicateEmails = [...duplicates.keys()];

    const existingEmails: string[] = [];
    for (const row of mapped) {
      if (!row.hrEmail) continue;
      const norm = normalizeEmail(row.hrEmail);
      const existing = await prisma.contact.findUnique({
        where: { hrEmailNormalized: norm },
      });
      if (existing) existingEmails.push(norm);
    }

    const previouslyContacted = await prisma.contact.findMany({
      where: {
        hrEmailNormalized: { in: existingEmails },
        lastContactedAt: { not: null },
      },
      select: { hrEmailNormalized: true, lastContactedAt: true },
    });

    return jsonOk({
      step: "validation",
      preview: {
        headers: preview.headers,
        rows: preview.rows.slice(0, 20),
        totalRows: preview.rows.length,
      },
      mappedCount: mapped.length,
      issues,
      duplicateEmails,
      existingEmails: [...new Set(existingEmails)],
      previouslyContacted,
      validRows: mapped.filter(
        (r) =>
          r.companyName &&
          r.hrEmail &&
          !issues.some((i) => i.rowIndex === r.rowIndex && i.severity === "error")
      ),
    });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to parse file.");
  }
}
