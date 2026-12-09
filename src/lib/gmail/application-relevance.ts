import { isReplySubject } from "./message-utils";

const UNRELATED_PATTERNS =
  /\b(unsubscribe|newsletter|view in browser|sale ends|promo code|webinar invite|happy hour|team lunch|birthday party|calendar invitation|google calendar|accepted:.*@)\b/i;

const APPLICATION_CONTEXT =
  /\b(application|resume|cv|opportunity|internship|position|role|profile|candidacy|your email|reaching out|heard back|follow(?:ing)? up)\b/i;

export function normalizeSubjectForCompare(subject: string): string {
  return subject
    .replace(/^(re|fwd|fw)\s*:\s*/gi, "")
    .trim()
    .toLowerCase();
}

function tokenize(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);
  return new Set(words);
}

export function subjectSimilarity(a: string, b: string): number {
  const ta = tokenize(normalizeSubjectForCompare(a));
  const tb = tokenize(normalizeSubjectForCompare(b));
  if (ta.size === 0 || tb.size === 0) return 0;
  let overlap = 0;
  for (const w of ta) {
    if (tb.has(w)) overlap++;
  }
  return overlap / Math.max(ta.size, tb.size);
}

export function isClearlyUnrelated(subject: string, body: string): boolean {
  const combined = `${subject}\n${body}`;
  if (UNRELATED_PATTERNS.test(combined)) return true;
  if (/\b(re|fwd|fw)\s*:\s*/i.test(subject) && !APPLICATION_CONTEXT.test(combined)) {
    const simOnly = subject.length < 40 && !APPLICATION_CONTEXT.test(body);
    if (simOnly && /\b(lunch|dinner|party|weekend|coffee)\b/i.test(combined)) return true;
  }
  return false;
}

export type RelevanceScore = {
  score: number;
  unrelated: boolean;
  reasons: string[];
};

export function scoreApplicationRelevance(input: {
  subject: string;
  body: string;
  sentSubject: string;
  sentBodyPreview?: string;
}): RelevanceScore {
  const reasons: string[] = [];
  if (isClearlyUnrelated(input.subject, input.body)) {
    return { score: 0, unrelated: true, reasons: ["unrelated_content"] };
  }

  let score = 0;
  const subjSim = subjectSimilarity(input.subject, input.sentSubject);
  if (subjSim >= 0.35) {
    score += 0.35;
    reasons.push("subject_overlap");
  }
  if (isReplySubject(input.subject) && subjSim >= 0.2) {
    score += 0.15;
    reasons.push("reply_subject");
  }
  const combined = `${input.subject}\n${input.body}`;
  if (APPLICATION_CONTEXT.test(combined)) {
    score += 0.3;
    reasons.push("application_context");
  }
  if (/\bfollowing up\b/i.test(input.subject)) {
    score += 0.2;
    reasons.push("follow_up_subject");
  }
  const sentTokens = tokenize(input.sentSubject);
  const bodyTokens = tokenize(input.body);
  let sentWordHits = 0;
  for (const w of sentTokens) {
    if (bodyTokens.has(w)) sentWordHits++;
  }
  if (sentWordHits >= 2) {
    score += 0.2;
    reasons.push("body_echoes_outreach");
  }
  if (input.sentBodyPreview && input.body.toLowerCase().includes(input.sentBodyPreview.slice(0, 40).toLowerCase())) {
    score += 0.1;
    reasons.push("body_quote");
  }

  return { score: Math.min(score, 1), unrelated: false, reasons };
}

export const RELEVANCE_AUTO_MATCH = 0.55;
export const RELEVANCE_REVIEW_MIN = 0.35;
