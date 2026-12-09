import nodemailer from "nodemailer";
import type Mail from "nodemailer/lib/mailer";

export type BuildMimeInput = {
  from: string;
  to: string;
  subject: string;
  text: string;
  resumePath?: string;
  resumeFilename?: string;
};

export async function buildRawMimeMessage(input: BuildMimeInput): Promise<string> {
  const attachments: Mail.Attachment[] = [];
  if (input.resumePath && input.resumeFilename) {
    attachments.push({
      filename: input.resumeFilename,
      path: input.resumePath,
      contentType: "application/pdf",
    });
  }

  const transport = nodemailer.createTransport({
    streamTransport: true,
    newline: "unix",
    buffer: true,
  });

  const info = await transport.sendMail({
    from: input.from,
    to: input.to,
    subject: input.subject,
    text: input.text,
    attachments,
  });

  const message = info.message;
  if (typeof message === "string") return message;
  if (Buffer.isBuffer(message)) return message.toString("utf8");
  throw new Error("Failed to build MIME message");
}

export function mimeIncludesPdfAttachment(raw: string, filename: string): boolean {
  const lower = raw.toLowerCase();
  const fn = filename.toLowerCase();
  return (
    lower.includes("content-type: application/pdf") &&
    (lower.includes(`filename="${fn}"`) || lower.includes(`filename=${fn}`))
  );
}
