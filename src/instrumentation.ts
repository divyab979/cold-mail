export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startGmailPoller } = await import("@/lib/background/poller");
    startGmailPoller();
  }
}
