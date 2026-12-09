import fs from "fs/promises";
import path from "path";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/api/response";
import { resumesDir, ensureDataDirs } from "@/lib/paths";

const MAX_BYTES = Number(process.env.MAX_RESUME_BYTES ?? 5_242_880);

export async function GET() {
  const resume = await prisma.resumeFile.findUnique({ where: { id: "current" } });
  return jsonOk({ resume });
}

export async function POST(request: Request) {
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return jsonError("Missing PDF file.");

  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    return jsonError("Only PDF resumes are supported.");
  }
  if (file.size > MAX_BYTES) {
    return jsonError(`File exceeds maximum size of ${MAX_BYTES} bytes.`);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.subarray(0, 4).toString() !== "%PDF") {
    return jsonError("File does not appear to be a valid PDF.");
  }

  ensureDataDirs();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storedPath = path.join(resumesDir, `resume-${Date.now()}-${safeName}`);
  await fs.writeFile(storedPath, buffer);

  const existing = await prisma.resumeFile.findUnique({ where: { id: "current" } });
  if (existing?.storedPath) {
    try {
      await fs.unlink(existing.storedPath);
    } catch {
      // ignore missing file
    }
  }

  const resume = await prisma.resumeFile.upsert({
    where: { id: "current" },
    create: {
      id: "current",
      filename: safeName,
      storedPath,
      sizeBytes: file.size,
      mimeType: "application/pdf",
    },
    update: {
      filename: safeName,
      storedPath,
      sizeBytes: file.size,
      uploadedAt: new Date(),
    },
  });

  return jsonOk({ resume });
}

export async function DELETE() {
  const existing = await prisma.resumeFile.findUnique({ where: { id: "current" } });
  if (existing?.storedPath) {
    try {
      await fs.unlink(existing.storedPath);
    } catch {
      // ignore
    }
  }
  await prisma.resumeFile.deleteMany({ where: { id: "current" } });
  return jsonOk({ deleted: true });
}
