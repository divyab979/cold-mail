"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";

const schema = z.object({
  name: z.string().optional(),
  subject: z.string().min(1),
  body: z.string().min(1),
  templateName: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

type Contact = { id: string; companyName: string; hrEmail: string; hrName?: string | null };

export default function ComposePage() {
  const router = useRouter();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [resume, setResume] = useState<{ filename: string; sizeBytes: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      subject: "",
      body:
        "Hello {{HR_NAME}},\n\nI hope you are doing well. I am reaching out to express my interest in internship or job opportunities at {{COMPANY_NAME}}. I have attached my resume for your consideration.\n\nThank you for your time.\n\nBest regards,",
    },
  });

  useEffect(() => {
    fetch("/api/contacts")
      .then((r) => r.json())
      .then((d) => setContacts(d.contacts ?? []));
    fetch("/api/resume")
      .then((r) => r.json())
      .then((d) => setResume(d.resume));
  }, []);

  async function saveTemplate() {
    const values = form.getValues();
    const res = await fetch("/api/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: values.templateName || "Default template",
        subject: values.subject,
        body: values.body,
        isDefault: true,
      }),
    });
    if (!res.ok) {
      const data = await res.json();
      setError(data.error ?? "Failed to save template");
      return;
    }
    setMessage("Template saved locally.");
  }

  async function createBatch() {
    setError(null);
    const values = form.getValues();
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      setError(parsed.error.message);
      return;
    }
    if (selected.size === 0) {
      setError("Select at least one contact.");
      return;
    }

    const res = await fetch("/api/batches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: values.name,
        subject: values.subject,
        body: values.body,
        contactIds: [...selected],
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Failed to create batch");
      return;
    }
    router.push(`/batches/${data.batch.id}`);
  }

  async function uploadResume(file: File) {
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch("/api/resume", { method: "POST", body: formData });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Resume upload failed");
      return;
    }
    setResume(data.resume);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Email composer</h1>
        <p className="mt-1 text-sm text-slate-400">
          Placeholders: <code className="text-indigo-300">{"{{HR_NAME}}"}</code>,{" "}
          <code className="text-indigo-300">{"{{COMPANY_NAME}}"}</code>
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Template">
          <form className="space-y-3" onSubmit={(e) => e.preventDefault()}>
            <input
              {...form.register("subject")}
              placeholder="Subject"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
            <textarea
              {...form.register("body")}
              rows={12}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono"
            />
            <input
              {...form.register("templateName")}
              placeholder="Template name (when saving)"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void saveTemplate()}
                className="rounded-lg border border-slate-600 px-4 py-2 text-sm hover:bg-slate-800"
              >
                Save template
              </button>
              <button
                type="button"
                onClick={() => void createBatch()}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500"
              >
                Generate batch previews
              </button>
            </div>
          </form>
        </Card>

        <div className="space-y-6">
          <Card title="Resume (PDF)">
            {resume ? (
              <p className="text-sm text-slate-300">
                {resume.filename} ({Math.round(resume.sizeBytes / 1024)} KB)
              </p>
            ) : (
              <p className="text-sm text-amber-200">No resume uploaded yet.</p>
            )}
            <input
              type="file"
              accept="application/pdf,.pdf"
              className="mt-3 block w-full text-sm"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void uploadResume(f);
              }}
            />
          </Card>

          <Card title={`Recipients (${selected.size} selected)`}>
            <div className="max-h-96 space-y-2 overflow-auto">
              {contacts.map((c) => (
                <label
                  key={c.id}
                  className="flex items-start gap-2 rounded-lg border border-slate-800 p-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={selected.has(c.id)}
                    onChange={(e) => {
                      const next = new Set(selected);
                      if (e.target.checked) next.add(c.id);
                      else next.delete(c.id);
                      setSelected(next);
                    }}
                  />
                  <span>
                    <span className="font-medium">{c.companyName}</span>
                    <br />
                    <span className="text-slate-400">{c.hrEmail}</span>
                  </span>
                </label>
              ))}
              {contacts.length === 0 && (
                <p className="text-sm text-slate-500">Import contacts first.</p>
              )}
            </div>
          </Card>
        </div>
      </div>

      {message ? <p className="text-sm text-emerald-300">{message}</p> : null}
      {error ? <p className="text-sm text-rose-300">{error}</p> : null}
    </div>
  );
}
