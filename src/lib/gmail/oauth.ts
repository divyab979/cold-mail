import { google } from "googleapis";
import { prisma } from "@/lib/db";
import { decryptSecret, encryptSecret } from "@/lib/crypto/tokens";
import { getGoogleScopes } from "./scopes";

export function getOAuth2Client() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI ??
    `${process.env.APP_URL ?? "http://localhost:3000"}/api/gmail/callback`;

  if (!clientId || !clientSecret) {
    throw new Error("Google OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.");
  }

  return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
}

export function getAuthorizationUrl(state: string): string {
  const oauth2 = getOAuth2Client();
  return oauth2.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: getGoogleScopes(),
    state,
  });
}

export async function saveTokensFromCode(code: string): Promise<{ email: string | null }> {
  const oauth2 = getOAuth2Client();
  const { tokens } = await oauth2.getToken(code);
  oauth2.setCredentials(tokens);

  const oauth2Api = google.oauth2({ version: "v2", auth: oauth2 });
  let email: string | null = null;
  try {
    const userInfo = await oauth2Api.userinfo.get();
    email = userInfo.data.email ?? null;
  } catch {
    email = null;
  }

  await prisma.oAuthCredentials.upsert({
    where: { id: "gmail" },
    create: {
      id: "gmail",
      email,
      accessTokenEncrypted: tokens.access_token
        ? encryptSecret(tokens.access_token)
        : null,
      refreshTokenEncrypted: tokens.refresh_token
        ? encryptSecret(tokens.refresh_token)
        : null,
      expiryDate: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
      scopes: getGoogleScopes().join(","),
    },
    update: {
      email,
      accessTokenEncrypted: tokens.access_token
        ? encryptSecret(tokens.access_token)
        : undefined,
      refreshTokenEncrypted: tokens.refresh_token
        ? encryptSecret(tokens.refresh_token)
        : undefined,
      expiryDate: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
      scopes: getGoogleScopes().join(","),
    },
  });

  return { email };
}

export async function disconnectGmail(): Promise<void> {
  await prisma.oAuthCredentials.deleteMany({ where: { id: "gmail" } });
}

export type GmailAuthStatus =
  | { connected: false; email?: null; error?: string }
  | { connected: true; email: string | null; scopes: string | null };

export async function getGmailAuthStatus(): Promise<GmailAuthStatus> {
  const creds = await prisma.oAuthCredentials.findUnique({ where: { id: "gmail" } });
  if (!creds?.refreshTokenEncrypted && !creds?.accessTokenEncrypted) {
    return { connected: false };
  }
  return {
    connected: true,
    email: creds.email,
    scopes: creds.scopes,
  };
}

export async function getAuthorizedOAuthClient() {
  const creds = await prisma.oAuthCredentials.findUnique({ where: { id: "gmail" } });
  if (!creds?.refreshTokenEncrypted && !creds?.accessTokenEncrypted) {
    throw new Error("Gmail is not connected. Connect your account in Settings.");
  }

  const oauth2 = getOAuth2Client();
  oauth2.setCredentials({
    access_token: creds.accessTokenEncrypted
      ? decryptSecret(creds.accessTokenEncrypted)
      : undefined,
    refresh_token: creds.refreshTokenEncrypted
      ? decryptSecret(creds.refreshTokenEncrypted)
      : undefined,
    expiry_date: creds.expiryDate?.getTime(),
  });

  oauth2.on("tokens", async (tokens) => {
    await prisma.oAuthCredentials.update({
      where: { id: "gmail" },
      data: {
        accessTokenEncrypted: tokens.access_token
          ? encryptSecret(tokens.access_token)
          : undefined,
        refreshTokenEncrypted: tokens.refresh_token
          ? encryptSecret(tokens.refresh_token)
          : undefined,
        expiryDate: tokens.expiry_date ? new Date(tokens.expiry_date) : undefined,
      },
    });
  });

  return oauth2;
}

export async function getGmailClient() {
  const auth = await getAuthorizedOAuthClient();
  return google.gmail({ version: "v1", auth });
}
