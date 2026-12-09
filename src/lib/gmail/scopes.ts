export const GMAIL_SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send";
export const GMAIL_READONLY_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
export const USERINFO_EMAIL_SCOPE = "https://www.googleapis.com/auth/userinfo.email";

export function getGoogleScopes(): string[] {
  const fromEnv = process.env.GOOGLE_SCOPES;
  if (fromEnv?.trim()) {
    return fromEnv.split(",").map((s) => s.trim()).filter(Boolean);
  }
  return [GMAIL_SEND_SCOPE, GMAIL_READONLY_SCOPE, USERINFO_EMAIL_SCOPE];
}
