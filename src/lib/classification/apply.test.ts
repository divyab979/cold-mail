import { describe, expect, it } from "vitest";
import { shouldApplyAutomaticStatus } from "./apply";
import { classifyReplyText } from "./rules";

describe("classification behavior", () => {
  it("classifies company offer as OFFER_RECEIVED not ACCEPTED", () => {
    const result = classifyReplyText("We are pleased to offer you the internship role.");
    expect(result.status).toBe("OFFER_RECEIVED");
    expect(result.status).not.toBe("ACCEPTED");
  });

  it("classifies explicit applicant acceptance as ACCEPTED", () => {
    const result = classifyReplyText("I accept the offer and look forward to joining.");
    expect(result.status).toBe("ACCEPTED");
  });

  it("classifies rejection clearly", () => {
    const result = classifyReplyText(
      "Unfortunately we will not be moving forward with your application."
    );
    expect(result.status).toBe("REJECTED");
  });

  it("marks contradictory messages as needs review", () => {
    const result = classifyReplyText(
      "We would like to offer you the role but unfortunately we cannot proceed with your application."
    );
    expect(result.needsReview).toBe(true);
  });

  it("does not let acknowledgement overwrite interview status", () => {
    const canApply = shouldApplyAutomaticStatus("INTERVIEW_REQUESTED", "ACKNOWLEDGED", {
      statusLockedManual: false,
    });
    expect(canApply).toBe(false);
  });

  it("respects manual status lock during sync", () => {
    const canApply = shouldApplyAutomaticStatus("AWAITING_RESPONSE", "REJECTED", {
      statusLockedManual: true,
    });
    expect(canApply).toBe(false);
  });
});
