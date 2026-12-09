import { getAuthorizationUrl } from "@/lib/gmail/oauth";
import { jsonOk } from "@/lib/api/response";
import crypto from "crypto";
import { cookies } from "next/headers";

export async function GET() {
  const state = crypto.randomBytes(16).toString("hex");
  const cookieStore = await cookies();
  cookieStore.set("gmail_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  const url = getAuthorizationUrl(state);
  return jsonOk({ url });
}
