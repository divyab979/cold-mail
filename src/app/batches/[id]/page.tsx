"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import Link from "next/link";

type Outgoing = {
  id: string;
  subject: string;
  body: string;
  sendStatus: string;
  contact: { companyName: string; hrEmail: string; hrName?: string | null };
};

type BatchSummary = {
  batch: {
    id: string;
    status: string;
    resumeFilename?: string | null;
    subjectSnapshot: string;
    bodySnapshot: string;
  };
  byStatus: Record<string, number>;
  unresolved: number;
};

export default function BatchDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const [batchId, setBatchId] = useState<string>("");
  const [summary, setSummary] = useState<BatchSummary | null>(null);
  const [emails, setEmails] = useState<Outgoing[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [polling, setPolling] = useState(false);

  useEffect(() => {
    void params.then((p) => setBatchId(p.id));
  }, [params]);

  useEffect(() => {
    if (!batchId) return;
    let cancelled = false;
    const run = async () => {
      const res = await fetch(`/api/batches/${batchId}`);
      const data = await res.json();
      if (cancelled) return;
      if (!res.ok) {
        setError(data.error ?? "Failed to load batch");
        return;
      }
      setSummary(data);
      setEmails(data.batch.outgoingEmails ?? []);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [batchId]);

  useEffect(() => {
    if (!polling || !batchId) return;
    const t = setInterval(() => {
      void fetch(`/api/batches/${batchId}`)
        .then((r) => r.json())
        .then((data) => {
          setSummary(data);
          setEmails(data.batch?.outgoingEmails ?? []);
        });
    }, 2000);
    return () => clearInterval(t);
  }, [polling, batchId]);

  async function approve() {
    const confirmText = window.prompt('Type SEND BATCH to approve this batch for sending:');
    if (confirmText !== "SEND BATCH") {
      setError("Approval cancelled — confirmation text did not match.");
      return;
    }
    const res = await fetch(`/api/batches/${batchId}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmText: "SEND BATCH" }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Approval failed");
      return;
    }
    window.location.reload();
  }

  async function startSend() {
    const ok = window.confirm(
      "Send individual emails to each approved recipient through Gmail? This cannot be undone automatically."
    );
    if (!ok) return;
    const res = await fetch(`/api/batches/${batchId}/send`, { method: "POST" });
    if (!res.ok) {
      const data = await res.json();
      setError(data.error ?? "Failed to start sending");
      return;
    }
    setPolling(true);
  }

  async function cancelPending() {
    await fetch(`/api/batches/${batchId}/cancel`, { method: "POST" });
    setPolling(false);
    window.location.reload();
  }

  async function saveEmail(id: string, subject: string, body: string) {
    const res = await fetch(`/api/outgoing/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject, body }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Update failed");
      return;
    }
    window.location.reload();
  }

  if (!summary) {
    return <p className="text-sm text-slate-400">Loading batch…</p>;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Batch review</h1>
          <p className="text-sm text-slate-400">
            Resume: {summary.batch.resumeFilename ?? "none"} · Unresolved placeholders:{" "}
            {summary.unresolved}
          </p>
        </div>
        <StatusBadge value={summary.batch.status} />
      </div>

      <Card title="Actions">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void approve()}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium"
          >
            Approve batch
          </button>
          <button
            type="button"
            onClick={() => void startSend()}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium"
          >
            Start sending
          </button>
          <button
            type="button"
            onClick={() => void cancelPending()}
            className="rounded-lg border border-slate-600 px-4 py-2 text-sm"
          >
            Cancel pending
          </button>
          <Link href="/batches" className="rounded-lg px-4 py-2 text-sm text-slate-400 hover:text-white">
            Back to list
          </Link>
        </div>
        <pre className="mt-3 text-xs text-slate-400">{JSON.stringify(summary.byStatus, null, 2)}</pre>
      </Card>

      <div className="space-y-4">
        {emails.map((email) => (
          <Card key={email.id}>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-medium">{email.contact.companyName}</p>
                <p className="text-xs text-slate-400">{email.contact.hrEmail}</p>
              </div>
              <StatusBadge value={email.sendStatus} />
            </div>
            <label className="block text-xs text-slate-400">Subject</label>
            <input
              className="mb-2 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-sm"
              value={email.subject}
              onChange={(e) =>
                setEmails((list) =>
                  list.map((x) => (x.id === email.id ? { ...x, subject: e.target.value } : x))
                )
              }
            />
            <label className="block text-xs text-slate-400">Body</label>
            <textarea
              className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-sm font-mono"
              rows={6}
              value={email.body}
              onChange={(e) =>
                setEmails((list) =>
                  list.map((x) => (x.id === email.id ? { ...x, body: e.target.value } : x))
                )
              }
            />
            <button
              type="button"
              className="mt-2 rounded bg-slate-800 px-3 py-1 text-xs"
              onClick={() => void saveEmail(email.id, email.subject, email.body)}
            >
              Save edits
            </button>
          </Card>
        ))}
      </div>

      {error ? <p className="text-sm text-rose-300">{error}</p> : null}
    </div>
  );
}
