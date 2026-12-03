"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileUp,
  Layers,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { apiFetch, ApiError } from "@/lib/api";

interface BatchDraftRow {
  jd: string;
  company_url: string;
  days: number;
}

const PRESETS = [
  {
    label: "Senior Full-Stack",
    url: "https://posthog.com",
    days: 5,
    jd: `Senior Full-Stack Engineer\n\nWe are looking for an engineer with 4+ years of TypeScript, React/Next.js, and Node.js experience to build customer-facing telemetry workflows.\n\nMust have:\n- Deep expertise in React state management, Next.js App Router, and accessible UI engineering\n- Production experience designing PostgreSQL or MongoDB schemas and REST/SSE APIs\n- Strong ownership, debugging skills, and mentoring junior engineers\n\nNice to have:\n- Experience with OpenTelemetry tracing or LLM streaming integrations`,
  },
  {
    label: "Forward Deployed Eng",
    url: "https://www.qwikbuild.com/",
    days: 5,
    jd: `Forward Deployed Engineer (FDE)\n\nPartner closely with customers to uncover root operational bottlenecks, push back on unnecessary complexity, define a sharp V1 scope, and ship production software over existing enterprise tools like SAP and Salesforce.\n\nWhat we're looking for:\n- Move with speed in execution and bias toward shipping working software in ambiguous environments\n- Write and review clean, production-grade code across TypeScript/JavaScript, Python, APIs, databases, and LLM/agentic workflows\n- Strong product intuition, customer empathy, and real-world adoption focus`,
  },
  {
    label: "2-Line Minimal Stub",
    url: "https://example.com",
    days: 2,
    jd: `Backend Developer needed for our core payments API.`,
  },
];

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
    <div className="space-y-6">
      <div className="border-b border-subtle pb-5">
        <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
          New Dossier
        </p>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ink">
          Build an Interview Prep Dossier
        </h1>
        <p className="mt-1.5 text-[15px] text-ink-secondary">
          Paste a job description and company website. Our multi-pass pipeline verifies every
          must-have requirement against real site research.
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          <div
            role="tablist"
            aria-label="Creation mode"
            className="inline-flex rounded-xl border border-subtle bg-surface p-1 shadow-sm"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "single"}
              onClick={() => setMode("single")}
              className={`min-h-[38px] rounded-lg px-4 py-1.5 text-sm font-semibold transition ${
                mode === "single"
                  ? "bg-accent-solid text-white"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              Single Role
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "batch"}
              onClick={() => setMode("batch")}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-4 py-1.5 text-sm font-semibold transition ${
                mode === "batch"
                  ? "bg-accent-solid text-white"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              Multi-Role / Batch
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {mode === "single" ? (
            <form onSubmit={handleSingleSubmit} className="surface-card space-y-5 p-6">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="company-url"
                    className="block text-xs font-semibold uppercase tracking-wide text-muted"
                  >
                    Company Website URL
                  </label>
                  <input
                    id="company-url"
                    type="url"
                    required
                    value={companyUrl}
                    onChange={(e) => setCompanyUrl(e.target.value)}
                    placeholder="https://posthog.com"
                    className="input-field mt-1.5"
                  />
                </div>

                <div>
                  <label
                    htmlFor="days-input"
                    className="block text-xs font-semibold uppercase tracking-wide text-muted"
                  >
                    Days Before Interview
                  </label>
                  <input
                    id="days-input"
                    type="number"
                    min={1}
                    max={60}
                    required
                    value={days}
                    onChange={(e) =>
                      setDays(Math.max(1, Math.min(60, Number(e.target.value) || 1)))
                    }
                    className="input-field mt-1.5 font-mono"
                  />
                  <div className="mt-1.5 flex gap-1.5">
                    {[3, 5, 14].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setDays(preset)}
                        className={`rounded-md px-2.5 py-0.5 font-mono text-xs font-medium transition ${
                          days === preset
                            ? "bg-accent-soft text-accent"
                            : "bg-elevated text-muted hover:text-ink"
                        }`}
                      >
                        {preset}d
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="jd-textarea"
                    className="block text-xs font-semibold uppercase tracking-wide text-muted"
                  >
                    Job Description
                  </label>
                  <span className="font-mono text-xs text-muted">
                    {jdChars} chars
                    {jdChars > 0 && jdChars < 120 ? " (brief — strictly honest)" : ""}
                  </span>
                </div>
                <textarea
                  id="jd-textarea"
                  required
                  minLength={5}
                  rows={10}
                  value={jd}
                  onChange={(e) => setJd(e.target.value)}
                  placeholder="Paste the full job posting here..."
                  className="input-field mt-1.5 leading-relaxed"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 text-xs text-ink-secondary">
                <input
                  type="checkbox"
                  checked={forceNew}
                  onChange={(e) => setForceNew(e.target.checked)}
                  className="h-4 w-4 rounded border-strong text-accent focus:ring-accent"
                />
                Generate a fresh dossier even if this posting was already submitted
              </label>

              <div className="flex justify-end">
                <button type="submit" disabled={submitting} className="btn-primary px-6">
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Starting pipeline...
                    </>
                  ) : (
                    <>
                      Research &amp; Build Dossier
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleBatchSubmit} className="surface-card space-y-6 p-6">
              <div className="surface-inset border-dashed p-5">
                <label className="flex cursor-pointer flex-col items-center gap-2 text-center">
                  <FileUp className="h-7 w-7 text-accent" aria-hidden="true" />
                  <span className="text-sm font-semibold text-ink">
                    {selectedFile
                      ? `Selected: ${selectedFile.name}`
                      : "Upload a .json or .csv file of roles"}
                  </span>
                  <span className="font-mono text-xs text-muted">
                    JSON: [{`{ "jd", "company_url", "days" }`}] · CSV: jd,company_url,days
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
                      className="text-xs font-semibold text-rose-600 hover:underline dark:text-rose-400"
                    >
                      Clear file and enter roles manually
                    </button>
                  </div>
                )}
              </div>

              {!selectedFile && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-ink">Or enter roles inline</h2>
                    <button
                      type="button"
                      onClick={() =>
                        setBatchRows((rows) => [...rows, { jd: "", company_url: "", days: 5 }])
                      }
                      className="btn-secondary"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add Role
                    </button>
                  </div>

                  {batchRows.map((row, idx) => (
                    <div key={idx} className="surface-inset space-y-3 p-4">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-semibold uppercase text-muted">
                          Role #{idx + 1}
                        </span>
                        {batchRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setBatchRows((rows) => rows.filter((_, i) => i !== idx))
                            }
                            className="rounded-lg p-1.5 text-muted hover:bg-rose-500/10 hover:text-rose-500"
                            aria-label={`Remove role ${idx + 1}`}
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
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
                          className="input-field sm:col-span-2 py-2"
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
                          className="input-field py-2 font-mono"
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
                        className="input-field py-2"
                      />
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end">
                <button type="submit" disabled={submitting} className="btn-primary px-6">
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Queuing batch...
                    </>
                  ) : (
                    <>
                      Generate All Dossiers
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Right Editorial Sidebar: Sample Presets & Pipeline Transparency */}
        <aside className="space-y-4 lg:col-span-4">
          {mode === "single" && (
            <div className="surface-card p-5">
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-muted">
                Quick Presets
              </p>
              <p className="mt-1 text-sm text-ink-secondary">
                Load a sample posting to test the pipeline:
              </p>
              <div className="mt-3 flex flex-col gap-2">
                {PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setJd(p.jd);
                      setCompanyUrl(p.url);
                      setDays(p.days);
                    }}
                    className="btn-secondary justify-between text-left"
                  >
                    <span>{p.label}</span>
                    <span className="font-mono text-xs text-muted">{p.days}d</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="surface-card p-5">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-muted">
              What Happens Next
            </p>
            <ol className="mt-3 space-y-2.5 text-sm leading-relaxed text-ink-secondary">
              {[
                "Extract must-have & nice-to-have requirements without invention.",
                "Crawl & rank company pages (careers, handbook, docs, case studies).",
                "Generate coding, debugging, system-design & behavioral questions.",
                "Run deterministic coverage passes & allocate your daily plan.",
              ].map((step, i) => (
                <li key={i} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}
