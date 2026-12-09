"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Card } from "@/components/ui/Card";

type GmailStatus = {
  connected: boolean;
  email?: string | null;
  lastSyncAt?: string | null;
  lastSyncError?: string | null;
  monitoringNote?: string;
};

function SettingsPage() {
  const search = useSearchParams();
  const [status, setStatus] = useState<GmailStatus | null>(null);
  const [testTo, setTestTo] = useState("");
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const gmailParam = search.get("gmail");
  const oauthMessage =
    gmailParam === "connected"
      ? "Gmail connected successfully."
      : gmailParam === "error"
        ? `Gmail connection failed: ${search.get("reason")}`
        : null;
  const message = actionMessage ?? oauthMessage;

  useEffect(() => {
    fetch("/api/gmail/status")
      .then((r) => r.json())
      .then(setStatus);
  }, []);

  async function connect() {
    const res = await fetch("/api/gmail/connect");
    const data = await res.json();
    if (data.url) window.location.href = data.url;
  }

  async function disconnect() {
    await fetch("/api/gmail/disconnect", { method: "POST" });
    const refreshed = await fetch("/api/gmail/status").then((r) => r.json());
    setStatus(refreshed);
  }

  async function sendTest() {
    const ok = window.confirm(`Send a test email to ${testTo}?`);
    if (!ok) return;
    const res = await fetch("/api/gmail/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to: testTo, confirm: true }),
    });
    const data = await res.json();
    setActionMessage(res.ok ? `Test sent (id: ${data.messageId})` : data.error);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <Card title="Gmail connection">
        {status?.connected ? (
          <p className="text-sm text-emerald-300">Connected as {status.email ?? "unknown"}</p>
        ) : (
          <p className="text-sm text-amber-200">Not connected</p>
        )}
        <p className="mt-2 text-xs text-slate-500">{status?.monitoringNote}</p>
        <p className="mt-1 text-xs text-slate-500">
          Last sync: {status?.lastSyncAt ? new Date(status.lastSyncAt).toLocaleString() : "never"}
          {status?.lastSyncError ? ` · Error: ${status.lastSyncError}` : ""}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void connect()}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm"
          >
            Connect Gmail
          </button>
          <button
            type="button"
            onClick={() => void disconnect()}
            className="rounded-lg border border-slate-600 px-4 py-2 text-sm"
          >
            Disconnect
          </button>
        </div>
      </Card>

      <Card title="Test email">
        <p className="text-sm text-slate-400">
          Sends a single test message to an address you confirm. Does not use batch sending.
        </p>
        <input
          value={testTo}
          onChange={(e) => setTestTo(e.target.value)}
          placeholder="you@example.com"
          className="mt-3 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={() => void sendTest()}
          className="mt-3 rounded-lg bg-emerald-600 px-4 py-2 text-sm"
        >
          Send test
        </button>
      </Card>

      <Card title="Google Cloud setup">
        <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-300">
          <li>Create a project in Google Cloud Console.</li>
          <li>Enable the Gmail API.</li>
          <li>Configure the OAuth consent screen (External or Internal).</li>
          <li>Add yourself as a test user if the app is in testing mode.</li>
          <li>Create OAuth client credentials (Web application).</li>
          <li>
            Set authorized redirect URI to{" "}
            <code className="text-indigo-300">http://localhost:3000/api/gmail/callback</code>
          </li>
          <li>Copy client ID and secret into <code>.env</code> (see <code>.env.example</code>).</li>
          <li>Restart the app and connect Gmail above.</li>
        </ol>
      </Card>

      {message ? <p className="text-sm text-slate-300">{message}</p> : null}
    </div>
  );
}

export default function SettingsPageWrapper() {
  return (
    <Suspense fallback={<p className="text-sm text-slate-400">Loading settings…</p>}>
      <SettingsPage />
    </Suspense>
  );
}
