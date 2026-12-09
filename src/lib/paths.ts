import path from "path";
import fs from "fs";

const projectRoot = path.join(process.cwd());

export const dataDir = path.join(projectRoot, "data");
export const uploadsDir = path.join(projectRoot, "uploads");
export const resumesDir = path.join(uploadsDir, "resumes");
export const spreadsheetsDir = path.join(uploadsDir, "spreadsheets");

export function ensureDataDirs(): void {
  for (const dir of [dataDir, uploadsDir, resumesDir, spreadsheetsDir]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}
