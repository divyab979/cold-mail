import { saveTokensFromCode } from "@/lib/gmail/oauth";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");

  const appUrl = process.env.APP_URL ?? "http://localhost:3000";
  if (error) {
    return NextResponse.redirect(`${appUrl}/settings?gmail=error&reason=${encodeURIComponent(error)}`);
  }

  const cookieStore = await cookies();
  const expected = cookieStore.get("gmail_oauth_state")?.value;
  cookieStore.delete("gmail_oauth_state");

  if (!code || !state || !expected || state !== expected) {
    return NextResponse.redirect(`${appUrl}/settings?gmail=error&reason=invalid_state`);
  }

  try {
    await saveTokensFromCode(code);
    return NextResponse.redirect(`${appUrl}/settings?gmail=connected`);
  } catch (err) {
    const reason = err instanceof Error ? err.message : "oauth_failed";
    return NextResponse.redirect(`${appUrl}/settings?gmail=error&reason=${encodeURIComponent(reason)}`);
  }
}
