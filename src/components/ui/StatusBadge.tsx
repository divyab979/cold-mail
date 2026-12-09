const styles: Record<string, string> = {
  AWAITING_RESPONSE: "bg-slate-700 text-slate-200",
  ACKNOWLEDGED: "bg-blue-900/50 text-blue-200",
  IN_PROGRESS: "bg-cyan-900/40 text-cyan-200",
  INTERVIEW_REQUESTED: "bg-violet-900/50 text-violet-200",
  OFFER_RECEIVED: "bg-indigo-900/50 text-indigo-200",
  ACCEPTED: "bg-emerald-900/50 text-emerald-200",
  NEEDS_REVIEW: "bg-orange-900/50 text-orange-200",
  REJECTED: "bg-rose-900/50 text-rose-200",
  ACTION_REQUIRED: "bg-amber-900/50 text-amber-200",
  SENT: "bg-emerald-900/40 text-emerald-200",
  PENDING: "bg-slate-700 text-slate-200",
  FAILED: "bg-rose-900/50 text-rose-200",
  APPROVED: "bg-indigo-900/50 text-indigo-200",
};

export function StatusBadge({ value }: { value: string }) {
  const label = value.replaceAll("_", " ");
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${styles[value] ?? "bg-slate-700 text-slate-200"}`}
    >
      {label}
    </span>
  );
}
