import { getGmailAuthStatus } from "@/lib/gmail/oauth";
import { prisma } from "@/lib/db";
import { jsonOk } from "@/lib/api/response";

export async function GET() {
  const status = await getGmailAuthStatus();
  const checkpoint = await prisma.processingCheckpoint.findUnique({
    where: { key: "gmail_inbox_sync" },
  });
  return jsonOk({
    ...status,
    monitoringNote:
      "Reply and bounce monitoring runs only while the local app is running.",
    lastSyncAt: checkpoint?.lastSuccessAt?.toISOString() ?? null,
    lastSyncError: checkpoint?.lastError ?? null,
    isSyncRunning: checkpoint?.isRunning ?? false,
  });
}
