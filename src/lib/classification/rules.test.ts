import { describe, expect, it } from "vitest";
import { classifyReplyText, isAutoReply, isLikelyBounce } from "./rules";

describe("classifyReplyText", () => {
  it("classifies interview requests", () => {
    const result = classifyReplyText("Would you be available for an interview next week?");
    expect(result.status).toBe("INTERVIEW_REQUESTED");
  });

  it("does not classify acknowledgement as acceptance", () => {
    const result = classifyReplyText(
      "We received your application and will review your profile."
    );
    expect(result.status).not.toBe("ACCEPTED");
    expect(result.status).toBeTruthy();
  });

  it("prefers interview over acknowledgement when both appear", () => {
    const result = classifyReplyText(
      "Thank you for applying. We received your resume and would like to schedule an interview."
    );
    expect(result.status).toBe("INTERVIEW_REQUESTED");
  });

  it("flags ambiguous offer language in acknowledgement", () => {
    const result = classifyReplyText("Thank you. We received your email about the offer timeline.");
    expect(result.needsReview).toBe(true);
  });
});

describe("isLikelyBounce", () => {
  it("detects mailer-daemon bounces", () => {
    expect(
      isLikelyBounce("Delivery failed", "Mail Delivery Subsystem <mailer-daemon@googlemail.com>")
    ).toBe(true);
  });

  it("bounce is not treated as offer or acceptance", () => {
    const bounceText = "Mail delivery failed permanently";
    expect(isLikelyBounce(bounceText, "mailer-daemon@google.com")).toBe(true);
    const classification = classifyReplyText(bounceText);
    expect(classification.status).not.toBe("ACCEPTED");
    expect(classification.status).not.toBe("OFFER_RECEIVED");
  });
});

describe("isAutoReply", () => {
  it("detects out-of-office responses", () => {
    expect(
      isAutoReply("I am out of office until Monday.", {
        subject: "Automatic reply: Out of office",
        autoSubmitted: "auto-replied",
      })
    ).toBe(true);
  });
});
