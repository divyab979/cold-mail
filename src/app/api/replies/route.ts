import { prisma } from "@/lib/db";
import { jsonOk } from "@/lib/api/response";

export async function GET() {
  const messages = await prisma.incomingMessage.findMany({
    orderBy: { receivedAt: "desc" },
    take: 100,
    include: {
      contact: true,
      outgoingEmail: { include: { contact: true } },
      classifications: true,
    },
  });
  return jsonOk({ messages });
}
