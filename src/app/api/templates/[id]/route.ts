import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/api/response";
import { z } from "zod";

const templateSchema = z.object({
  name: z.string().min(1).optional(),
  subject: z.string().min(1).optional(),
  body: z.string().min(1).optional(),
  isDefault: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const parsed = templateSchema.safeParse(await request.json());
  if (!parsed.success) return jsonError(parsed.error.message);

  if (parsed.data.isDefault) {
    await prisma.emailTemplate.updateMany({ data: { isDefault: false } });
  }

  const template = await prisma.emailTemplate.update({
    where: { id },
    data: parsed.data,
  });
  return jsonOk({ template });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  await prisma.emailTemplate.delete({ where: { id } });
  return jsonOk({ deleted: true });
}
