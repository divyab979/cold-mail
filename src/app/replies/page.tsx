"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";

type Message = {
  id: string;
  subject?: string | null;
  fromAddress: string;
  receivedAt: string;
  messageType: string;
  snippet?: string | null;
  contact?: { companyName: string } | null;
  classifications?: Array<{ status: string; needsReview: boolean; confidence?: number | null }>;
};

export default function RepliesPage() {
  const [messages, setMessages] = useState<Message[]>([]);

  useEffect(() => {
    fetch("/api/replies")
      .then((r) => r.json())
      .then((d) => setMessages(d.messages ?? []));
  }, []);

  async function syncNow() {
    await fetch("/api/gmail/sync", { method: "POST" });
    const d = await fetch("/api/replies").then((r) => r.json());
    setMessages(d.messages ?? []);
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Replies & outcomes</h1>
        <button
          type="button"
          onClick={() => void syncNow()}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm"
        >
          Sync Gmail now
        </button>
      </div>
      <p className="text-sm text-slate-400">
        Classifications use deterministic rules. Uncertain matches are flagged for manual review on
        the contact page.
      </p>
      <div className="space-y-3">
        {messages.map((m) => (
          <Card key={m.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-medium">{m.subject || "(no subject)"}</p>
                <p className="text-xs text-slate-400">
                  {m.fromAddress} · {new Date(m.receivedAt).toLocaleString()}
                  {m.contact ? ` · ${m.contact.companyName}` : ""}
                </p>
              </div>
              <StatusBadge value={m.messageType} />
            </div>
            <p className="mt-2 text-sm text-slate-300">{m.snippet}</p>
            {m.classifications?.[0] && (
              <p className="mt-2 text-xs text-slate-400">
                Suggested: {m.classifications[0].status.replaceAll("_", " ")} (
                {Math.round((m.classifications[0].confidence ?? 0) * 100)}% confidence)
                {m.classifications[0].needsReview ? " · needs review" : ""}
              </p>
            )}
          </Card>
        ))}
        {messages.length === 0 && (
          <p className="text-sm text-slate-500">No synced messages yet. Connect Gmail in Settings.</p>
        )}
      </div>
    </div>
  );
}
