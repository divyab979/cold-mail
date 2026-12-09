"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";

const STATUSES = [
  "AWAITING_RESPONSE",
  "ACKNOWLEDGED",
  "IN_PROGRESS",
  "INTERVIEW_REQUESTED",
  "OFFER_RECEIVED",
  "ACCEPTED",
  "REJECTED",
  "ACTION_REQUIRED",
  "NEEDS_REVIEW",
] as const;

export default function ContactDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const [id, setId] = useState("");
  const [contact, setContact] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    void params.then((p) => setId(p.id));
  }, [params]);

  useEffect(() => {
    if (!id) return;
    fetch(`/api/contacts/${id}`)
      .then((r) => r.json())
      .then((d) => setContact(d.contact));
  }, [id]);

  async function updateStatus(status: string) {
    await fetch(`/api/contacts/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const refreshed = await fetch(`/api/contacts/${id}`).then((r) => r.json());
    setContact(refreshed.contact);
  }

  if (!contact) return <p className="text-sm text-slate-400">Loading…</p>;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{String(contact.companyName)}</h1>
        <p className="text-sm text-slate-400">{String(contact.hrEmail)}</p>
        <div className="mt-2">
          <StatusBadge value={String(contact.applicationStatus)} />
        </div>
      </div>

      <Card title="Manual status correction">
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => void updateStatus(s)}
              className="rounded border border-slate-700 px-2 py-1 text-xs hover:bg-slate-800"
            >
              {s.replaceAll("_", " ")}
            </button>
          ))}
        </div>
      </Card>

      <Card title="Timeline">
        <pre className="overflow-auto text-xs text-slate-300">
          {JSON.stringify(
            {
              emails: contact.outgoingEmails,
              replies: contact.incomingMessages,
              history: contact.statusHistory,
            },
            null,
            2
          )}
        </pre>
      </Card>
    </div>
  );
}
