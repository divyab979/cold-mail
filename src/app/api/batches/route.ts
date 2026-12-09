import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/api/response";
import { createBatchFromContacts } from "@/lib/batch/service";
import { z } from "zod";

const createSchema = z.object({
  name: z.string().optional(),
  subject: z.string().min(1),
  body: z.string().min(1),
  templateId: z.string().optional(),
  contactIds: z.array(z.string()).min(1),
  sendCap: z.number().int().positive().optional(),
});

export async function GET() {
  const batches = await prisma.sendingBatch.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { _count: { select: { outgoingEmails: true } } },
  });
  return jsonOk({ batches });
}

export async function POST(request: Request) {
  const parsed = createSchema.safeParse(await request.json());
  if (!parsed.success) return jsonError(parsed.error.message);

  const resume = await prisma.resumeFile.findUnique({ where: { id: "current" } });

  const batch = await createBatchFromContacts({
    ...parsed.data,
    resumeFilename: resume?.filename,
    resumePath: resume?.storedPath,
  });

  return jsonOk({ batch });
}
