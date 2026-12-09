import type { gmail_v1 } from "googleapis";
import { extractHeader, normalizeRfc822Id } from "./message-utils";

export async function fetchRfc822MessageId(
  gmail: gmail_v1.Gmail,
  gmailMessageId: string
): Promise<string | null> {
  const res = await gmail.users.messages.get({
    userId: "me",
    id: gmailMessageId,
    format: "metadata",
    metadataHeaders: ["Message-ID"],
  });
  const headers = res.data.payload?.headers ?? [];
  const raw = extractHeader(headers, "Message-ID");
  if (!raw) return null;
  return normalizeRfc822Id(raw);
}
