"use client";

import { useState } from "react";
import { Card } from "@/components/ui/Card";
import type { ContactField } from "@/lib/import/spreadsheet";

const FIELDS: { key: ContactField; label: string; required?: boolean }[] = [
  { key: "company_name", label: "Company name", required: true },
  { key: "hr_email", label: "HR email", required: true },
  { key: "hr_name", label: "HR name (optional)" },
  { key: "notes", label: "Notes (optional)" },
];

export default function ImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<ContactField, string | null>>({
    company_name: null,
    hr_email: null,
    hr_name: null,
    notes: null,
  });
  const [preview, setPreview] = useState<Record<string, unknown> | null>(null);
  const [strategy, setStrategy] = useState<"skip" | "update" | "import_all">("skip");
  const [summary, setSummary] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function uploadForMapping(selected: File) {
    setFile(selected);
    setError(null);
    setSummary(null);
    setLoading(true);
    const form = new FormData();
    form.append("file", selected);
    const res = await fetch("/api/import/preview", { method: "POST", body: form });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(data.error ?? "Upload failed");
      return;
    }
    const hdrs: string[] = data.preview.headers;
    setHeaders(hdrs);
    const suggested: Record<ContactField, string | null> = {
      company_name: null,
      hr_email: null,
      hr_name: null,
      notes: null,
    };
    for (const h of hdrs) {
      const lower = h.toLowerCase();
      if (!suggested.company_name && /company/.test(lower)) suggested.company_name = h;
      if (!suggested.hr_email && /(email|e-mail)/.test(lower)) suggested.hr_email = h;
      if (
        !suggested.hr_name &&
        /(hr|name|contact)/.test(lower) &&
        !/(company|email)/.test(lower)
      ) {
        suggested.hr_name = h;
      }
      if (!suggested.notes && /note/.test(lower)) suggested.notes = h;
    }
    setMapping(suggested);
    setPreview(data.preview);
  }

  async function validateImport() {
    if (!file) return;
    setLoading(true);
    setError(null);
    const form = new FormData();
    form.append("file", file);
    form.append("mapping", JSON.stringify(mapping));
    const res = await fetch("/api/import/preview", { method: "POST", body: form });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(data.error ?? "Validation failed");
      return;
    }
    setPreview(data);
  }

  async function commitImport() {
    if (!file) return;
    setLoading(true);
    setError(null);
    const form = new FormData();
    form.append("file", file);
    form.append(
      "payload",
      JSON.stringify({ mapping, strategy, skipRowIndices: [] })
    );
    const res = await fetch("/api/import/commit", { method: "POST", body: form });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(data.error ?? "Import failed");
      return;
    }
    setSummary(data.summary);
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Import contacts</h1>
        <p className="mt-1 text-sm text-slate-400">
          Upload CSV or Excel. Required fields: company name and HR email.
        </p>
      </div>

      <Card>
        <input
          type="file"
          accept=".csv,.xlsx,.xls"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void uploadForMapping(f);
          }}
          className="block w-full text-sm text-slate-300 file:mr-4 file:rounded-lg file:border-0 file:bg-indigo-600 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white"
        />
      </Card>

      {headers.length > 0 && (
        <Card title="Column mapping">
          <div className="grid gap-4 md:grid-cols-2">
            {FIELDS.map((field) => (
              <label key={field.key} className="block text-sm">
                <span className="text-slate-300">
                  {field.label}
                  {field.required ? " *" : ""}
                </span>
                <select
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                  value={mapping[field.key] ?? ""}
                  onChange={(e) =>
                    setMapping((m) => ({
                      ...m,
                      [field.key]: e.target.value || null,
                    }))
                  }
                >
                  <option value="">— Select column —</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => void validateImport()}
            className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500 disabled:opacity-50"
          >
            Preview validation
          </button>
        </Card>
      )}

      {preview && typeof preview === "object" && "mappedCount" in (preview as object) && (
        <Card title="Validation summary">
          <pre className="overflow-auto text-xs text-slate-300">
            {JSON.stringify(preview, null, 2)}
          </pre>
          <label className="mt-4 block text-sm text-slate-300">
            Existing contacts strategy
            <select
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={strategy}
              onChange={(e) => setStrategy(e.target.value as typeof strategy)}
            >
              <option value="skip">Skip existing</option>
              <option value="update">Update existing details</option>
              <option value="import_all">Skip duplicates only (import new)</option>
            </select>
          </label>
          <button
            type="button"
            disabled={loading}
            onClick={() => void commitImport()}
            className="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium hover:bg-emerald-500 disabled:opacity-50"
          >
            Import valid rows
          </button>
        </Card>
      )}

      {summary && (
        <Card title="Import complete">
          <pre className="text-sm text-emerald-200">{JSON.stringify(summary, null, 2)}</pre>
        </Card>
      )}

      {error ? <p className="text-sm text-rose-300">{error}</p> : null}
    </div>
  );
}
