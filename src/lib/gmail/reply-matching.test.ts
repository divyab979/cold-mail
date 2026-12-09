import { describe, expect, it } from "vitest";
import { matchIncomingToSentEmail, type SentEmailRecord } from "./reply-matching";

const baseSent: SentEmailRecord[] = [
  {
    id: "out-1",
    contactId: "c-1",
    gmailMessageId: "gm-abc",
    gmailThreadId: "thread-1",
    rfc822MessageId: "msg-id-abc@mail.gmail.com",
    sentAt: new Date("2026-01-01"),
    hrEmailNormalized: "hr@acme.com",
    subject: "Internship opportunity at Acme Corp",
    bodyPreview: "Hello, I am reaching out regarding internship opportunities at Acme Corp.",
  },
];

describe("matchIncomingToSentEmail", () => {
  it("same-thread reply still works", () => {
    const outcome = matchIncomingToSentEmail({
      sentEmails: baseSent,
      threadId: "thread-1",
      fromEmailNormalized: "hr@acme.com",
      subject: "Re: Internship",
      body: "Thanks for your email",
    });
    expect(outcome.kind).toBe("matched");
    if (outcome.kind === "matched") {
      expect(outcome.match.outgoingEmailId).toBe("out-1");
      expect(outcome.match.matchType).toBe("thread");
    }
  });

  it("ignores unknown sender", () => {
    const outcome = matchIncomingToSentEmail({
      sentEmails: baseSent,
      threadId: "other-thread",
      fromEmailNormalized: "newsletter@spam.com",
      subject: "Weekly digest",
      body: "Sale ends today",
    });
    expect(outcome.kind).toBe("none");
  });

  it("ignores unrelated new-thread email from known sender", () => {
    const outcome = matchIncomingToSentEmail({
      sentEmails: baseSent,
      threadId: "new-thread",
      fromEmailNormalized: "hr@acme.com",
      subject: "Re: Team lunch on Friday",
      body: "Are you joining the team lunch?",
    });
    expect(outcome.kind).toBe("none");
  });

  it("matches new-thread application reply with body context", () => {
    const outcome = matchIncomingToSentEmail({
      sentEmails: baseSent,
      threadId: "new-thread-2",
      fromEmailNormalized: "hr@acme.com",
      subject: "Following up on your application",
      body: "Thank you for reaching out about the internship opportunity at Acme Corp.",
      receivedAt: new Date("2026-02-01"),
    });
    expect(outcome.kind).toBe("matched");
    if (outcome.kind === "matched") {
      expect(outcome.match.matchType).toBe("sender_application_reply");
      expect(outcome.match.suppressStatusUpdate).toBe(false);
    }
  });

  it("flags ambiguous when multiple outreach sends tie", () => {
    const sent: SentEmailRecord[] = [
      ...baseSent,
      {
        id: "out-2",
        contactId: "c-1",
        gmailMessageId: "gm-def",
        gmailThreadId: "thread-2",
        rfc822MessageId: "msg-def@mail.gmail.com",
        sentAt: new Date("2026-01-15"),
        hrEmailNormalized: "hr@acme.com",
        subject: "Job application for engineering role",
        bodyPreview: "I am interested in engineering opportunities.",
      },
    ];
    const outcome = matchIncomingToSentEmail({
      sentEmails: sent,
      threadId: "new-thread-3",
      fromEmailNormalized: "hr@acme.com",
      subject: "Re: application",
      body: "We received your application and are reviewing your profile.",
      receivedAt: new Date("2026-02-01"),
    });
    expect(outcome.kind === "review" || (outcome.kind === "matched" && outcome.match.ambiguous)).toBe(
      true
    );
  });

  it("associates in-reply-to via RFC Message-ID", () => {
    const outcome = matchIncomingToSentEmail({
      sentEmails: baseSent,
      inReplyTo: "<msg-id-abc@mail.gmail.com>",
      fromEmailNormalized: "hr@acme.com",
      subject: "Re: Application",
      body: "Interview next week?",
    });
    expect(outcome.kind).toBe("matched");
    if (outcome.kind === "matched") expect(outcome.match.matchType).toBe("in_reply_to");
  });
});
