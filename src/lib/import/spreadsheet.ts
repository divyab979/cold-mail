import * as XLSX from "xlsx";
import { isValidEmail, normalizeEmail } from "@/lib/email/normalize";

export type ContactField = "company_name" | "hr_email" | "hr_name" | "notes";

export const REQUIRED_FIELDS: ContactField[] = ["company_name", "hr_email"];
export const OPTIONAL_FIELDS: ContactField[] = ["hr_name", "notes"];
export const ALL_FIELDS: ContactField[] = [...REQUIRED_FIELDS, ...OPTIONAL_FIELDS];

export type ParsedRow = Record<string, string>;

export type SpreadsheetPreview = {
  headers: string[];
  rows: ParsedRow[];
  sheetName: string;
};

export function parseSpreadsheetBuffer(
  buffer: Buffer,
  filename: string
): SpreadsheetPreview {
  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: false });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error("Spreadsheet contains no sheets.");
  }
  const sheet = workbook.Sheets[sheetName];
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
    raw: false,
  });

  if (json.length === 0) {
    throw new Error("Spreadsheet has no data rows.");
  }

  const headers = Object.keys(json[0] ?? {}).map((h) => String(h).trim());
  const rows: ParsedRow[] = json.map((row) => {
    const out: ParsedRow = {};
    for (const [key, value] of Object.entries(row)) {
      out[String(key).trim()] = sanitizeCell(String(value ?? ""));
    }
    return out;
  });

  const ext = filename.toLowerCase();
  if (!ext.endsWith(".csv") && !ext.endsWith(".xlsx") && !ext.endsWith(".xls")) {
    throw new Error("Unsupported file format. Use .csv or .xlsx.");
  }

  return { headers, rows, sheetName };
}

function sanitizeCell(value: string): string {
  const trimmed = value.trim();
  if (/^[=+\-@]/.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}

export type MappedContactRow = {
  rowIndex: number;
  companyName: string;
  hrEmail: string;
  hrName?: string;
  notes?: string;
};

export type RowValidationIssue = {
  rowIndex: number;
  field?: ContactField;
  message: string;
  severity: "error" | "warning";
};

export function mapRows(
  rows: ParsedRow[],
  mapping: Record<ContactField, string | null>
): { mapped: MappedContactRow[]; issues: RowValidationIssue[] } {
  const mapped: MappedContactRow[] = [];
  const issues: RowValidationIssue[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const companyName = getMappedValue(row, mapping.company_name);
    const hrEmail = getMappedValue(row, mapping.hr_email);
    const hrName = getMappedValue(row, mapping.hr_name);
    const notes = getMappedValue(row, mapping.notes);

    if (!companyName && !hrEmail) {
      issues.push({
        rowIndex: i,
        message: "Empty row skipped.",
        severity: "warning",
      });
      continue;
    }

    if (!companyName) {
      issues.push({
        rowIndex: i,
        field: "company_name",
        message: "Company name is required.",
        severity: "error",
      });
    }
    if (!hrEmail) {
      issues.push({
        rowIndex: i,
        field: "hr_email",
        message: "HR email is required.",
        severity: "error",
      });
    } else if (!isValidEmail(hrEmail)) {
      issues.push({
        rowIndex: i,
        field: "hr_email",
        message: `Invalid email: ${hrEmail}`,
        severity: "error",
      });
    }

    mapped.push({
      rowIndex: i,
      companyName,
      hrEmail,
      hrName: hrName || undefined,
      notes: notes || undefined,
    });
  }

  return { mapped, issues };
}

function getMappedValue(row: ParsedRow, column: string | null): string {
  if (!column) return "";
  return (row[column] ?? "").trim();
}

export function findDuplicateEmailsInFile(
  mapped: MappedContactRow[]
): Map<string, number[]> {
  const indexByEmail = new Map<string, number[]>();
  for (const row of mapped) {
    if (!row.hrEmail) continue;
    const key = normalizeEmail(row.hrEmail);
    const list = indexByEmail.get(key) ?? [];
    list.push(row.rowIndex);
    indexByEmail.set(key, list);
  }
  const duplicates = new Map<string, number[]>();
  for (const [email, indices] of indexByEmail) {
    if (indices.length > 1) duplicates.set(email, indices);
  }
  return duplicates;
}

export function escapeForExport(value: string): string {
  const dangerous = /^[=+\-@]/.test(value);
  const escaped = value.replace(/"/g, '""');
  if (dangerous || escaped.includes(",") || escaped.includes("\n")) {
    return `"${escaped}"`;
  }
  return escaped;
}
