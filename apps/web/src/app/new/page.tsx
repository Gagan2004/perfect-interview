"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, FileUp, Layers, Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { apiFetch, ApiError } from "@/lib/api";

interface BatchDraftRow {
  jd: string;
  company_url: string;
  days: number;
}

export default function NewKitPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [mode, setMode] = useState<"single" | "batch">("single");
  const [jd, setJd] = useState("");
  const [companyUrl, setCompanyUrl] = useState("");
  const [days, setDays] = useState(5);
  const [forceNew, setForceNew] = useState(false);

  const [batchRows, setBatchRows] = useState<BatchDraftRow[]>([
    { jd: "", company_url: "", days: 5 },
    { jd: "", company_url: "", days: 5 },
  ]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (authLoading || !user) {
    return null;
  }

  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ kitId: string }>("/api/kits", {
        method: "POST",
        body: JSON.stringify({
          jd,
          company_url: companyUrl.trim(),
          days,
          forceNew,
        }),
      });
      router.push(`/kits/${res.kitId}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to start generation.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleBatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      let res: { kitIds: string[] };
      if (selectedFile) {
        const form = new FormData();
        form.append("file", selectedFile);
        res = await apiFetch<{ kitIds: string[] }>("/api/kits/batch", {
          method: "POST",
          body: form,
        });
      } else {
        const validRows = batchRows.filter((r) => r.jd.trim() && r.company_url.trim());
        if (validRows.length === 0) {
          throw new Error("Add at least one complete role + company URL pair, or upload a file.");
        }
        res = await apiFetch<{ kitIds: string[] }>("/api/kits/batch", {
          method: "POST",
          body: JSON.stringify({ items: validRows }),
        });
      }

      if (res.kitIds.length === 1) {
        router.push(`/kits/${res.kitIds[0]}`);
      } else {
        router.push("/");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Batch submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const jdChars = jd.trim().length;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Generate Interview Prep Kit
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Paste the job description and company website. We crawl the company&apos;s site,
          check public interview signals, close coverage gaps, and allocate your schedule.
        </p>
      </div>

      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
        <button
          type="button"
          onClick={() => setMode("single")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            mode === "single"
              ? "bg-indigo-600 text-white"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Sparkles className="h-4 w-4" />
          Single Role
        </button>
        <button
          type="button"
          onClick={() => setMode("batch")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            mode === "batch"
              ? "bg-indigo-600 text-white"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Layers className="h-4 w-4" />
          Multi-Role / Batch Upload
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {mode === "single" ? (
        <form
          onSubmit={handleSingleSubmit}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="company-url" className="block text-sm font-medium text-slate-700">
                Company Website URL
              </label>
              <input
                id="company-url"
                type="url"
                required
                value={companyUrl}
                onChange={(e) => setCompanyUrl(e.target.value)}
                placeholder="https://posthog.com"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
              />
              <p className="mt-1 text-xs text-slate-500">
                We automatically crawl and rank links to find product, engineering, and hiring pages.
              </p>
            </div>

            <div>
              <label htmlFor="days-input" className="block text-sm font-medium text-slate-700">
                Days Until Interview
              </label>
              <input
                id="days-input"
                type="number"
                min={1}
                max={60}
                required
                value={days}
                onChange={(e) => setDays(Math.max(1, Math.min(60, Number(e.target.value) || 1)))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
              />
              <p className="mt-1 text-xs text-slate-500">1 to 60 days</p>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="jd-textarea" className="block text-sm font-medium text-slate-700">
                Job Description (pasted text)
              </label>
              <span className="text-xs text-slate-500">
                {jdChars} chars {jdChars > 0 && jdChars < 120 ? "(brief posting — kit will stay strictly honest)" : ""}
              </span>
            </div>
            <textarea
              id="jd-textarea"
              required
              minLength={5}
              rows={10}
              value={jd}
              onChange={(e) => setJd(e.target.value)}
              placeholder="Paste the full job posting here (title, responsibilities, must-have & nice-to-have requirements)..."
              className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={forceNew}
              onChange={(e) => setForceNew(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Generate a fresh kit even if I already submitted this exact posting and company
          </label>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Starting pipeline...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Research &amp; Generate Kit
                </>
              )}
            </button>
          </div>
        </form>
      ) : (
        <form
          onSubmit={handleBatchSubmit}
          className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5">
            <label className="flex cursor-pointer flex-col items-center gap-2 text-center">
              <FileUp className="h-7 w-7 text-indigo-600" />
              <span className="text-sm font-medium text-slate-800">
                {selectedFile
                  ? `Selected: ${selectedFile.name}`
                  : "Upload a .json or .csv file of roles"}
              </span>
              <span className="text-xs text-slate-500">
                JSON array: [{`{ "jd": "...", "company_url": "https://...", "days": 5 }`}] · CSV
                columns: jd,company_url,days
              </span>
              <input
                type="file"
                accept=".json,.csv"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
            </label>
            {selectedFile && (
              <div className="mt-3 text-center">
                <button
                  type="button"
                  onClick={() => setSelectedFile(null)}
                  className="text-xs font-medium text-red-600 hover:underline"
                >
                  Clear file and enter roles manually instead
                </button>
              </div>
            )}
          </div>

          {!selectedFile && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-800">Or enter roles directly</h2>
                <button
                  type="button"
                  onClick={() =>
                    setBatchRows((rows) => [...rows, { jd: "", company_url: "", days: 5 }])
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Role
                </button>
              </div>

              {batchRows.map((row, idx) => (
                <div
                  key={idx}
                  className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Role #{idx + 1}
                    </span>
                    {batchRows.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setBatchRows((rows) => rows.filter((_, i) => i !== idx))
                        }
                        className="text-slate-400 hover:text-red-600"
                        aria-label={`Remove role ${idx + 1}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <input
                      type="url"
                      placeholder="https://company.com"
                      value={row.company_url}
                      onChange={(e) => {
                        const val = e.target.value;
                        setBatchRows((rows) =>
                          rows.map((r, i) => (i === idx ? { ...r, company_url: val } : r))
                        );
                      }}
                      className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                    />
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={row.days}
                      onChange={(e) => {
                        const val = Math.max(1, Math.min(60, Number(e.target.value) || 1));
                        setBatchRows((rows) =>
                          rows.map((r, i) => (i === idx ? { ...r, days: val } : r))
                        );
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                  <textarea
                    rows={3}
                    placeholder="Paste job description..."
                    value={row.jd}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBatchRows((rows) =>
                        rows.map((r, i) => (i === idx ? { ...r, jd: val } : r))
                      );
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm"
                  />
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Queuing batch...
                </>
              ) : (
                <>
                  <Layers className="h-4 w-4" />
                  Generate All Kits
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
