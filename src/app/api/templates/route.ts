import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/api/response";
import { z } from "zod";

const templateSchema = z.object({
  name: z.string().min(1),
  subject: z.string().min(1),
  body: z.string().min(1),
  isDefault: z.boolean().optional(),
});

export async function GET() {
  const templates = await prisma.emailTemplate.findMany({ orderBy: { updatedAt: "desc" } });
  return jsonOk({ templates });
}

export async function POST(request: Request) {
  const parsed = templateSchema.safeParse(await request.json());
  if (!parsed.success) return jsonError(parsed.error.message);

  if (parsed.data.isDefault) {
    await prisma.emailTemplate.updateMany({ data: { isDefault: false } });
  }

  const template = await prisma.emailTemplate.create({
    data: {
      name: parsed.data.name,
      subject: parsed.data.subject,
      body: parsed.data.body,
      isDefault: parsed.data.isDefault ?? false,
    },
  });

  return jsonOk({ template });
}
