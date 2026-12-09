import { sendTestEmail } from "@/lib/gmail/send";
import { jsonError, jsonOk } from "@/lib/api/response";
import { z } from "zod";
import { isValidEmail } from "@/lib/email/normalize";

const schema = z.object({
  to: z.string(),
  confirm: z.literal(true),
});

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return jsonError("Confirmation required to send test email.");
  if (!isValidEmail(parsed.data.to)) return jsonError("Invalid email address.");

  const result = await sendTestEmail(parsed.data.to);
  if (!result.ok) return jsonError(result.error, 502);
  return jsonOk({ messageId: result.gmailMessageId });
}
