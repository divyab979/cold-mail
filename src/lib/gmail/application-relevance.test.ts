import { describe, expect, it } from "vitest";
import { isClearlyUnrelated, scoreApplicationRelevance } from "./application-relevance";

describe("application relevance", () => {
  it("scores a genuine application follow-up highly", () => {
    const score = scoreApplicationRelevance({
      subject: "Re: Internship opportunity at Acme Corp",
      body: "Thanks for reaching out about the internship opportunity.",
      sentSubject: "Internship opportunity at Acme Corp",
      sentBodyPreview: "Hello, I am reaching out regarding internship opportunities.",
    });
    expect(score.unrelated).toBe(false);
    expect(score.score).toBeGreaterThanOrEqual(0.55);
  });

  it("marks lunch invite as unrelated", () => {
    expect(
      isClearlyUnrelated("Re: Team lunch", "Want to grab lunch on Friday?")
    ).toBe(true);
  });
});
