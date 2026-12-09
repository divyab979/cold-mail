"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";

type Batch = {
  id: string;
  name: string | null;
  status: string;
  createdAt: string;
  _count: { outgoingEmails: number };
};

export default function BatchesPage() {
  const [batches, setBatches] = useState<Batch[]>([]);

  useEffect(() => {
    fetch("/api/batches")
      .then((r) => r.json())
      .then((d) => setBatches(d.batches ?? []));
  }, []);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-2xl font-semibold">Batches</h1>
      <Card>
        <ul className="divide-y divide-slate-800">
          {batches.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-4 py-3">
              <div>
                <Link href={`/batches/${b.id}`} className="font-medium text-indigo-300 hover:underline">
                  {b.name || `Batch ${b.id.slice(0, 8)}`}
                </Link>
                <p className="text-xs text-slate-500">
                  {new Date(b.createdAt).toLocaleString()} · {b._count.outgoingEmails} recipients
                </p>
              </div>
              <StatusBadge value={b.status} />
            </li>
          ))}
          {batches.length === 0 && (
            <li className="py-6 text-sm text-slate-500">No batches yet. Compose a campaign to create one.</li>
          )}
        </ul>
      </Card>
    </div>
  );
}
