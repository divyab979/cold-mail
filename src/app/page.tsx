"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  Building2,
  Mail,
  MessageSquare,
  RefreshCw,
  Search,
  Briefcase,
  CheckCircle2,
  XCircle,
  AlertCircle,
} from "lucide-react";

type Stats = {
  companiesContacted: number;
  awaiting: number;
  replies: number;
  interview: number;
  offers: number;
  accepted: number;
  rejected: number;
  needsReview: number;
  lastSyncAt: string | null;
  lastSyncError: string | null;
  gmailConnected: boolean;
  gmailEmail: string | null;
};

type ApplicationRow = {
  id: string;
  companyName: string;
  hrName?: string | null;
  hrEmail: string;
  applicationStatus: string;
  firstContactedAt?: string | null;
  lastActivityAt?: string | null;
  latestSummary?: string | null;
  hasHumanReply: boolean;
};

type TimelineItem = {
  kind: "outgoing" | "incoming";
  at: string;
  subject?: string | null;
  snippet?: string | null;
  messageType?: string;
};

const STATUS_OPTIONS = [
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

export default function OverviewPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [apps, setApps] = useState<ApplicationRow[]>([]);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sort, setSort] = useState("lastActivity");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState("");

  const fetchDashboard = useCallback(async () => {
    const [statsRes, appsRes] = await Promise.all([
      fetch("/api/dashboard/stats"),
      fetch(
        `/api/applications?sort=${sort}${statusFilter ? `&status=${statusFilter}` : ""}${q ? `&q=${encodeURIComponent(q)}` : ""}`
      ),
    ]);
    setStats(await statsRes.json());
    const appsData = await appsRes.json();
    setApps(appsData.applications ?? []);
  }, [q, sort, statusFilter]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const [statsRes, appsRes] = await Promise.all([
          fetch("/api/dashboard/stats"),
          fetch(
            `/api/applications?sort=${sort}${statusFilter ? `&status=${statusFilter}` : ""}${q ? `&q=${encodeURIComponent(q)}` : ""}`
          ),
        ]);
        if (cancelled) return;
        setStats(await statsRes.json());
        const appsData = await appsRes.json();
        setApps(appsData.applications ?? []);
      } catch {
        if (!cancelled) setError("Failed to load dashboard.");
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [q, sort, statusFilter]);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    fetch(`/api/contacts/${selectedId}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        const contact = data.contact;
        if (!contact) return;
        const items: TimelineItem[] = [];
        for (const o of contact.outgoingEmails ?? []) {
          items.push({
            kind: "outgoing",
            at: o.sentAt ?? o.createdAt,
            subject: o.subject,
            snippet: o.body?.slice(0, 160),
          });
        }
        for (const m of contact.incomingMessages ?? []) {
          items.push({
            kind: "incoming",
            at: m.receivedAt,
            subject: m.subject,
            snippet: m.snippet,
            messageType: m.messageType,
          });
        }
        items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
        setTimeline(items);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const metricCards = useMemo(() => {
    if (!stats) return [];
    return [
      { label: "Companies contacted", value: stats.companiesContacted, icon: Building2 },
      { label: "Awaiting response", value: stats.awaiting, icon: Mail },
      { label: "Replies received", value: stats.replies, icon: MessageSquare },
      { label: "Interviews", value: stats.interview, icon: Briefcase },
      { label: "Offers received", value: stats.offers, icon: AlertCircle },
      { label: "Accepted", value: stats.accepted, icon: CheckCircle2 },
      { label: "Rejected", value: stats.rejected, icon: XCircle },
      { label: "Needs review", value: stats.needsReview, icon: AlertCircle },
    ];
  }, [stats]);

  async function syncNow() {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const res = await fetch("/api/gmail/sync", { method: "POST" });
      const data = await res.json();
      if (data.error) setSyncMessage(`Sync failed: ${data.error}`);
      else
        setSyncMessage(
          `Sync: fetched ${data.fetchedFromGmail ?? 0}, saved ${data.saved ?? data.processed ?? 0}, ` +
            `ignored ${data.ignoredUnrelated ?? data.skipped ?? 0}, duplicates ${data.duplicatesSkipped ?? 0}, ` +
            `classified ${data.classified ?? 0}, updated ${data.applicationsUpdated ?? 0}.` +
            (data.errors?.length ? ` Errors: ${data.errors.join("; ")}` : "")
        );
      await fetchDashboard();
    } catch {
      setSyncMessage("Sync failed.");
    } finally {
      setSyncing(false);
    }
  }

  async function updateStatus(contactId: string, status: string) {
    await fetch(`/api/contacts/${contactId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, notes: statusNote || undefined }),
    });
    setStatusNote("");
    await fetchDashboard();
    if (selectedId === contactId) setSelectedId(contactId);
  }

  const selected = apps.find((a) => a.id === selectedId);
  const visibleTimeline = selectedId ? timeline : [];

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-white">Applications</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            Track outreach, replies, and outcomes. Gmail acceptance does not prove delivery to the
            recipient inbox.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span
            className={`rounded-full px-3 py-1 ${stats?.gmailConnected ? "bg-emerald-900/40 text-emerald-200" : "bg-amber-900/40 text-amber-200"}`}
          >
            Gmail: {stats?.gmailConnected ? stats.gmailEmail ?? "connected" : "not connected"}
          </span>
          <button
            type="button"
            disabled={syncing}
            onClick={() => void syncNow()}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 font-medium hover:bg-indigo-500 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
            Sync now
          </button>
        </div>
      </div>

      {syncMessage ? <p className="text-sm text-slate-300">{syncMessage}</p> : null}
      {error ? <p className="text-sm text-rose-300">{error}</p> : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metricCards.map((m) => {
          const Icon = m.icon;
          return (
            <Card key={m.label} className="border-slate-800/80 bg-slate-900/70">
              <div className="flex items-start justify-between">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{m.label}</p>
                <Icon className="h-4 w-4 text-slate-500" />
              </div>
              <p className="mt-3 text-3xl font-semibold tabular-nums text-white">{m.value}</p>
            </Card>
          );
        })}
      </div>

      <Card title="Application pipeline" className="border-slate-800/80">
        <div className="mb-4 flex flex-col gap-3 md:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search company, contact, email…"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-sm"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          >
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>{s.replaceAll("_", " ")}</option>
            ))}
          </select>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          >
            <option value="lastActivity">Sort: last activity</option>
            <option value="contacted">Sort: date contacted</option>
          </select>
        </div>

        {apps.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">
            No applications yet. Import contacts, send a batch, then sync Gmail to track replies.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-slate-800 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Company</th>
                  <th className="py-2 pr-4">Contact</th>
                  <th className="py-2 pr-4">First contacted</th>
                  <th className="py-2 pr-4">Last activity</th>
                  <th className="py-2 pr-4">Latest message</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {apps.map((app) => (
                  <tr key={app.id} className="border-b border-slate-800/80 hover:bg-slate-800/30">
                    <td className="py-3 pr-4 font-medium text-white">{app.companyName}</td>
                    <td className="py-3 pr-4 text-slate-300">
                      {app.hrName ? `${app.hrName} · ` : ""}
                      {app.hrEmail}
                    </td>
                    <td className="py-3 pr-4 text-slate-400">
                      {app.firstContactedAt
                        ? new Date(app.firstContactedAt).toLocaleDateString()
                        : "—"}
                    </td>
                    <td className="py-3 pr-4 text-slate-400">
                      {app.lastActivityAt
                        ? new Date(app.lastActivityAt).toLocaleString()
                        : "—"}
                    </td>
                    <td className="max-w-xs truncate py-3 pr-4 text-slate-400">
                      {app.latestSummary ?? (app.hasHumanReply ? "Reply received" : "No reply yet")}
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge value={app.applicationStatus} />
                    </td>
                    <td className="py-3">
                      <button
                        type="button"
                        onClick={() => setSelectedId(app.id)}
                        className="text-indigo-300 hover:underline"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-slate-500">
          Last successful sync:{" "}
          {stats?.lastSyncAt ? new Date(stats.lastSyncAt).toLocaleString() : "Never"}
          {stats?.lastSyncError ? ` · Last error: ${stats.lastSyncError}` : ""}
        </p>
      </Card>

      {selected && (
        <Card title={`Conversation · ${selected.companyName}`} className="border-indigo-900/40">
          <div className="mb-4 flex flex-wrap gap-2">
            {STATUS_OPTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void updateStatus(selected.id, s)}
                className="rounded-full border border-slate-700 px-2 py-1 text-xs hover:bg-slate-800"
              >
                {s.replaceAll("_", " ")}
              </button>
            ))}
          </div>
          <input
            value={statusNote}
            onChange={(e) => setStatusNote(e.target.value)}
            placeholder="Optional note for manual status change"
            className="mb-4 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <div className="space-y-3">
            {visibleTimeline.length === 0 ? (
              <p className="text-sm text-slate-500">No messages stored for this application yet.</p>
            ) : (
              visibleTimeline.map((item, idx) => (
                <div
                  key={idx}
                  className={`rounded-lg border p-3 ${
                    item.kind === "outgoing"
                      ? "border-slate-700 bg-slate-950/60"
                      : item.messageType === "BOUNCE"
                        ? "border-rose-900/50 bg-rose-950/20"
                        : "border-emerald-900/40 bg-emerald-950/10"
                  }`}
                >
                  <p className="text-xs text-slate-500">
                    {item.kind === "outgoing" ? "Sent" : item.messageType ?? "Incoming"} ·{" "}
                    {new Date(item.at).toLocaleString()}
                  </p>
                  <p className="mt-1 font-medium text-slate-200">{item.subject}</p>
                  <p className="mt-1 text-sm text-slate-400">{item.snippet}</p>
                </div>
              ))
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
