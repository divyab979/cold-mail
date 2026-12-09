import { disconnectGmail } from "@/lib/gmail/oauth";
import { jsonOk } from "@/lib/api/response";

export async function POST() {
  await disconnectGmail();
  return jsonOk({ disconnected: true });
}
