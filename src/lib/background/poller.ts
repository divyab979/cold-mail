import { syncGmailInbox } from "@/lib/gmail/monitor";
import { prisma } from "@/lib/db";

let intervalHandle: ReturnType<typeof setInterval> | null = null;
let started = false;

export function startGmailPoller(): void {
  if (started) return;
  if (process.env.NODE_ENV === "test" || process.env.VITEST === "true") return;

  const intervalMs = Number(process.env.GMAIL_POLL_INTERVAL_MS ?? 120_000);
  started = true;

  const tick = async () => {
    try {
      const creds = await prisma.oAuthCredentials.findUnique({ where: { id: "gmail" } });
      if (!creds?.refreshTokenEncrypted && !creds?.accessTokenEncrypted) return;
      await syncGmailInbox();
    } catch {
      // errors recorded in checkpoint
    }
  };

  void tick();
  intervalHandle = setInterval(() => void tick(), intervalMs);
}

export function stopGmailPoller(): void {
  if (intervalHandle) clearInterval(intervalHandle);
  intervalHandle = null;
  started = false;
}
