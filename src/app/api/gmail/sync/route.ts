import { syncGmailInbox } from "@/lib/gmail/monitor";
import { jsonOk } from "@/lib/api/response";

export async function POST() {
  const result = await syncGmailInbox();
  return jsonOk(result);
}
