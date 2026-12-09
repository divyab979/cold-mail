# cold-mail

Personal cold email dashboard — local-first outreach manager.

Local-first cold outreach manager: import HR contacts from spreadsheets, compose a generalized template, preview personalized messages, approve batches, send individually through your personal Gmail account, and track replies, bounces, and application outcomes.

## Requirements

- Node.js 20+ (LTS recommended)
- macOS / Linux / Windows (developed for local use on a Mac)
- Google Cloud OAuth credentials with Gmail API enabled

## Quick start

```bash
cp .env.example .env
# Edit .env — set TOKEN_ENCRYPTION_KEY and Google OAuth values

npm install
npx prisma migrate dev
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment variables

See `.env.example`. Important values:

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | SQLite file under `data/` (gitignored) |
| `TOKEN_ENCRYPTION_KEY` | 32-byte hex key for encrypting OAuth tokens at rest |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | OAuth web client |
| `GOOGLE_REDIRECT_URI` | `http://localhost:3000/api/gmail/callback` |
| `SEND_DELAY_MS` | Pause between Gmail sends (default 2000) |
| `DEFAULT_SEND_CAP` | Max sends per batch (default 50) |
| `GMAIL_POLL_INTERVAL_MS` | Background reply/bounce poll interval |

## Google Cloud / Gmail setup

1. Create a project in [Google Cloud Console](https://console.cloud.google.com/).
2. **APIs & Services → Library** → enable **Gmail API**.
3. **OAuth consent screen** → configure app name, support email, scopes (`gmail.send`, `gmail.readonly`, `userinfo.email`), add your Google account as a **test user** while in testing mode.
4. **Credentials → Create credentials → OAuth client ID** → type **Web application**.
5. Authorized redirect URI: `http://localhost:3000/api/gmail/callback`
6. Copy Client ID and Client Secret into `.env`.
7. Restart `npm run dev`, open **Settings**, click **Connect Gmail**.

Use **Send test** in Settings to verify sending to an address you confirm.

## Workflow

1. **Import** — Upload `.csv` / `.xlsx`, map columns, validate, import.
2. **Compose** — Write subject/body with `{{HR_NAME}}` and `{{COMPANY_NAME}}`, upload PDF resume, select contacts, generate batch.
3. **Batches** — Review per-recipient previews, edit individuals, **Approve batch**, then **Start sending** (explicit confirmation).
4. **Replies** — While the app is running, background polling ingests replies/bounces; rule-based classification suggests application statuses (manual override on contact detail).
5. **Contacts** — Search, timelines, delete contact (API) and status history.

## Privacy & Git

Personal data stays on disk under `data/` and `uploads/` (both gitignored). `.env` is gitignored. OAuth tokens are encrypted with `TOKEN_ENCRYPTION_KEY` in SQLite.

- **Git** ignores local files listed in `.gitignore`; it does not delete already-tracked secrets.
- **Cursor** can still read workspace files depending on your settings — `.gitignore` does not limit the IDE.

Never commit spreadsheets, resumes, databases, or `.env`.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server |
| `npm run build` | Production build |
| `npm run start` | Start production server |
| `npm run lint` | ESLint |
| `npm run test` | Vitest unit tests |
| `npm run test:e2e` | Playwright (starts dev server) |
| `npx tsc --noEmit` | TypeScript check |

## Limitations (honest)

- **Gmail API acceptance ≠ inbox delivery.** Bounces are detected when failure notifications arrive; silence does not prove delivery.
- **Spam placement** cannot be verified for recipients' mailboxes on personal Gmail.
- **Monitoring** runs only while the local Next.js server is running.
- **Classification** is rule-based; ambiguous replies are flagged for manual review.
- Real Gmail OAuth was **not verified** in CI; use Settings to validate on your machine.

## Troubleshooting

- **OAuth redirect mismatch** — Redirect URI in Google Console must match `GOOGLE_REDIRECT_URI` exactly.
- **invalid_state** — Retry connect; complete OAuth within 10 minutes.
- **TOKEN_ENCRYPTION_KEY** — If changed after connecting Gmail, reconnect (old ciphertext cannot decrypt).
- **Send failures** — Check quotas, reconnect Gmail, inspect batch error details on each outgoing row.

## Architecture

- **Next.js App Router** UI + Route Handlers
- **SQLite + Prisma** persistence (`data/cold-mail.db`)
- **googleapis** Gmail send + inbox read
- **nodemailer** MIME construction (PDF attachment)
- **xlsx** spreadsheet parsing
- **instrumentation.ts** starts inbox polling on server boot
