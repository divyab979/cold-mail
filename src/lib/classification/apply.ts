import type { ApplicationStatus } from "@prisma/client";
import type { ClassificationResult } from "./rules";

/** Higher rank = more advanced in pipeline; auto-updates must not downgrade. */
const STATUS_RANK: Record<ApplicationStatus, number> = {
  AWAITING_RESPONSE: 0,
  ACKNOWLEDGED: 1,
  IN_PROGRESS: 2,
  ACTION_REQUIRED: 3,
  INTERVIEW_REQUESTED: 4,
  OFFER_RECEIVED: 5,
  NEEDS_REVIEW: 2,
  ACCEPTED: 6,
  REJECTED: 6,
};

export function shouldApplyAutomaticStatus(
  currentStatus: ApplicationStatus,
  nextStatus: ApplicationStatus,
  options: { statusLockedManual: boolean }
): boolean {
  if (options.statusLockedManual) return false;
  if (nextStatus === "REJECTED") return true;
  return STATUS_RANK[nextStatus] >= STATUS_RANK[currentStatus];
}

export function resolveStatusFromClassification(
  result: ClassificationResult
): ApplicationStatus | null {
  if (result.needsReview && !result.status) return "NEEDS_REVIEW";
  if (result.needsReview && result.status === "ACKNOWLEDGED") return "NEEDS_REVIEW";
  if (!result.status) return result.needsReview ? "NEEDS_REVIEW" : null;
  if (result.needsReview) return "NEEDS_REVIEW";
  return result.status;
}
