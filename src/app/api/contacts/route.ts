import { prisma } from "@/lib/db";
import { jsonOk } from "@/lib/api/response";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim();
  const status = searchParams.get("status");

  const contacts = await prisma.contact.findMany({
    where: {
      AND: [
        q
          ? {
              OR: [
                { companyName: { contains: q } },
                { hrEmail: { contains: q } },
                { hrName: { contains: q } },
              ],
            }
          : {},
        status ? { applicationStatus: status as never } : {},
      ],
    },
    orderBy: { updatedAt: "desc" },
    take: 500,
  });

  return jsonOk({ contacts });
}
