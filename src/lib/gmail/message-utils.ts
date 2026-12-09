import { normalizeEmail } from "@/lib/email/normalize";

export function parseFromAddress(fromHeader: string): string {
  const match = fromHeader.match(/<([^>]+)>/);
  return normalizeEmail(match?.[1] ?? fromHeader);
}

export function extractHeader(
  headers: Array<{ name?: string | null; value?: string | null }>,
  name: string
): string {
  return (
    headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value ?? ""
  );
}

export function normalizeRfc822Id(id: string): string {
  return id.replace(/^<|>$/g, "").trim().toLowerCase();
}

export function extractRfc822IdsFromReferences(value: string): string[] {
  const ids: string[] = [];
  const angle = value.match(/<[^>]+>/g) ?? [];
  for (const token of angle) {
    const norm = normalizeRfc822Id(token);
    if (norm) ids.push(norm);
  }
  for (const part of value.split(/\s+/)) {
    const norm = normalizeRfc822Id(part);
    if (norm && !ids.includes(norm)) ids.push(norm);
  }
  return ids;
}

export function isReplySubject(subject: string): boolean {
  return /^(re|fwd|fw)\s*:/i.test(subject.trim());
}

export function hasReplyHeaders(inReplyTo?: string | null, references?: string | null): boolean {
  return Boolean(inReplyTo?.trim() || references?.trim());
}

/** Gmail `after:` expects Unix time in seconds, not milliseconds. */
export function buildGmailAfterQuery(lastCheckpointValue: string | null): string {
  if (!lastCheckpointValue) return "newer_than:30d";
  try {
    const raw = BigInt(lastCheckpointValue);
    const seconds = raw > BigInt(10_000_000_000) ? raw / BigInt(1000) : raw;
    return `after:${seconds.toString()}`;
  } catch {
    return "newer_than:30d";
  }
}

export function internalDateToCheckpoint(internalDateMs: string): string {
  const ms = BigInt(internalDateMs);
  return (ms / BigInt(1000)).toString();
}

export function checkpointToInternalMs(checkpoint: string | null): bigint | null {
  if (!checkpoint) return null;
  try {
    const raw = BigInt(checkpoint);
    return raw > BigInt(10_000_000_000) ? raw : raw * BigInt(1000);
  } catch {
    return null;
  }
}

export function shouldSkipAsOwnMessage(
  fromEmailNormalized: string,
  connectedEmailNormalized: string | null,
  labelIds?: string[] | null
): boolean {
  if (connectedEmailNormalized && fromEmailNormalized === connectedEmailNormalized) {
    return true;
  }
  if (labelIds?.includes("SENT") && !labelIds?.includes("INBOX")) {
    return true;
  }
  return false;
}
