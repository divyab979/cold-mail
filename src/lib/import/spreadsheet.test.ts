import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import {
  findDuplicateEmailsInFile,
  mapRows,
  parseSpreadsheetBuffer,
} from "./spreadsheet";

describe("spreadsheet import", () => {
  it("parses CSV buffer and maps columns", () => {
    const sheet = XLSX.utils.aoa_to_sheet([
      ["Company", "Email", "Name"],
      ["Acme", "hr@acme.com", "Jane"],
      ["Beta", "invalid", ""],
    ]);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Contacts");
    const buffer = XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;

    const preview = parseSpreadsheetBuffer(buffer, "contacts.xlsx");
    expect(preview.rows).toHaveLength(2);

    const { mapped, issues } = mapRows(preview.rows, {
      company_name: "Company",
      hr_email: "Email",
      hr_name: "Name",
      notes: null,
    });
    expect(mapped).toHaveLength(2);
    expect(issues.some((i) => i.field === "hr_email" && i.severity === "error")).toBe(true);
  });

  it("detects duplicate emails in file", () => {
    const dupes = findDuplicateEmailsInFile([
      { rowIndex: 0, companyName: "A", hrEmail: "same@test.com" },
      { rowIndex: 1, companyName: "B", hrEmail: "same@test.com" },
    ]);
    expect(dupes.get("same@test.com")).toEqual([0, 1]);
  });
});
