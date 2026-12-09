"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";

type Contact = {
  id: string;
  companyName: string;
  hrEmail: string;
  hrName?: string | null;
  applicationStatus: string;
  lastContactedAt?: string | null;
};

export default function ContactsPage() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [q, setQ] = useState("");

  useEffect(() => {
    const url = q ? `/api/contacts?q=${encodeURIComponent(q)}` : "/api/contacts";
    fetch(url)
      .then((r) => r.json())
      .then((d) => setContacts(d.contacts ?? []));
  }, [q]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <h1 className="text-2xl font-semibold">Contacts</h1>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search company, email, or name"
        className="w-full max-w-md rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
      />
      <Card>
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-slate-500">
            <tr>
              <th className="pb-2">Company</th>
              <th className="pb-2">Email</th>
              <th className="pb-2">Status</th>
              <th className="pb-2">Last contacted</th>
            </tr>
          </thead>
          <tbody>
            {contacts.map((c) => (
              <tr key={c.id} className="border-t border-slate-800">
                <td className="py-2">
                  <Link href={`/contacts/${c.id}`} className="text-indigo-300 hover:underline">
                    {c.companyName}
                  </Link>
                </td>
                <td className="py-2 text-slate-300">{c.hrEmail}</td>
                <td className="py-2">
                  <StatusBadge value={c.applicationStatus} />
                </td>
                <td className="py-2 text-slate-400">
                  {c.lastContactedAt ? new Date(c.lastContactedAt).toLocaleDateString() : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
