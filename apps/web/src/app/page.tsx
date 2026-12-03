"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  Plus,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ReadinessRing } from "@/components/ReadinessRing";
import { useToast } from "@/components/ToastContext";
import { apiFetch } from "@/lib/api";
import { computeKitReadiness } from "@/lib/readiness";
import type { KitDocument } from "@/lib/types";

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const { pushToast } = useToast();
  const [kits, setKits] = useState<KitDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "completed" | "active">("all");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadKits = useCallback(async () => {
    try {
      setError(null);
      const data = await apiFetch<{ kits: KitDocument[] }>("/api/kits");
      setKits(data.kits);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load kits.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && user) {
      void loadKits();
    } else if (!authLoading && !user) {
      setLoading(false);
    }
  }, [authLoading, user, loadKits]);

  useEffect(() => {
    const hasActive = kits.some((k) => k.status === "queued" || k.status === "running");
    if (!hasActive) return;
    const timer = setInterval(() => void loadKits(), 4000);
    return () => clearInterval(timer);
  }, [kits, loadKits]);

  const handleConfirmDelete = async () => {
    if (!confirmDeleteId) return;
    const targetId = confirmDeleteId;
    setConfirmDeleteId(null);
    const prev = kits;
    setKits((curr) => curr.filter((k) => k._id !== targetId));
    try {
      await apiFetch(`/api/kits/${targetId}`, { method: "DELETE" });
      pushToast({ message: "Dossier deleted", variant: "info" });
    } catch {
      setKits(prev);
      pushToast({ message: "Could not delete dossier. Restored.", variant: "error" });
    }
  };

  if (authLoading || (!user && loading)) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-muted">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden="true" />
        Loading your dossiers...
      </div>
    );
  }

  if (!user) return null;

  const filtered = kits.filter((item) => {
    if (statusFilter === "completed" && item.status !== "completed") return false;
    if (statusFilter === "active" && item.status !== "queued" && item.status !== "running") {
      return false;
    }
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    const company = item.kit?.source.company.toLowerCase() ?? "";
    const role = item.kit?.role.title.toLowerCase() ?? "";
    const url = item.input.company_url.toLowerCase();
    return company.includes(q) || role.includes(q) || url.includes(q);
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-subtle pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
            Interview Studio
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            Your Prep Dossiers
          </h1>
          <p className="mt-1.5 text-[15px] text-ink-secondary">
            Each dossier combines crawled company research, requirement-verified questions,
            and timed practice.
          </p>
        </div>

        <Link href="/new" className="btn-primary shrink-0">
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Prep Dossier
        </Link>
      </div>

      {kits.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full max-w-sm">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Filter dossiers"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by company, role, or URL..."
              className="input-field pl-10"
            />
          </div>

          <div className="inline-flex rounded-xl border border-subtle bg-surface p-1">
            {(
              [
                { id: "all", label: `All (${kits.length})` },
                {
                  id: "completed",
                  label: `Ready (${kits.filter((k) => k.status === "completed").length})`,
                },
                {
                  id: "active",
                  label: `In Progress (${
                    kits.filter((k) => k.status === "queued" || k.status === "running").length
                  })`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  statusFilter === tab.id
                    ? "bg-accent-soft text-accent"
                    : "text-muted hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2].map((n) => (
            <div key={n} className="surface-card h-48 animate-pulse p-6">
              <div className="h-4 w-24 rounded bg-elevated" />
              <div className="mt-4 h-6 w-2/3 rounded bg-elevated" />
              <div className="mt-2 h-4 w-1/3 rounded bg-elevated" />
              <div className="mt-8 h-3 w-full rounded bg-elevated" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="surface-card border-dashed p-10 text-center">
          <FileText className="mx-auto h-8 w-8 text-accent" aria-hidden="true" />
          <h2 className="mt-3 font-display text-xl font-semibold tracking-tight text-ink">
            {kits.length === 0 ? "No interview dossiers yet" : "No matching dossiers"}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-[15px] text-muted">
            {kits.length === 0
              ? "Paste a job description and company website, or upload a batch file to generate your first tailored prep dossier."
              : "Try clearing your search or switching status filter."}
          </p>
          {kits.length === 0 && (
            <Link href="/new" className="btn-primary mt-5">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create first dossier
            </Link>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((doc) => {
            const kit = doc.kit;
            const totalReqs = kit?.role.requirements.length ?? 0;
            const uncovered = kit?.coverage.uncovered_requirement_ids.length ?? 0;
            const coveredPct =
              totalReqs > 0 ? Math.round(((totalReqs - uncovered) / totalReqs) * 100) : 100;
            const readiness = kit ? computeKitReadiness(kit, doc.meta) : null;

            return (
              <article
                key={doc._id}
                className="surface-card group flex flex-col justify-between p-6 transition duration-200 hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={doc.status} percent={doc.progress.percent} />
                      <span className="inline-flex items-center gap-1 rounded-full border border-subtle bg-elevated px-2.5 py-0.5 font-mono text-xs font-medium text-ink-secondary">
                        <Calendar className="h-3 w-3" aria-hidden="true" />
                        {doc.input.days}d plan
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {readiness && (
                        <ReadinessRing
                          percent={readiness.readinessScore}
                          size={42}
                          label={`${readiness.readinessScore}% interview readiness`}
                        />
                      )}
                      <button
                        type="button"
                        aria-label={`Delete ${kit?.role.title || "dossier"}`}
                        onClick={() => setConfirmDeleteId(doc._id)}
                        className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-muted transition hover:bg-rose-500/10 hover:text-rose-500"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <Link href={`/kits/${doc._id}`} className="mt-4 block">
                    <h2 className="font-display text-xl font-semibold leading-snug tracking-tight text-ink transition group-hover:text-accent">
                      {kit?.role.title || "Researching Role & Company..."}
                    </h2>
                    <p className="mt-1 text-[15px] font-medium text-ink-secondary">
                      {kit?.source.company || doc.input.company_url}
                      {kit?.source.location &&
                        kit.source.location.toLowerCase() !== "not specified" && (
                          <span className="text-muted"> · {kit.source.location}</span>
                        )}
                    </p>
                  </Link>

                  {doc.status === "failed" && doc.error && (
                    <p className="mt-2.5 line-clamp-2 text-sm text-rose-600 dark:text-rose-400">
                      {doc.error.message}
                    </p>
                  )}

                  {doc.warnings.length > 0 && doc.status === "completed" && (
                    <p className="mt-2.5 inline-flex items-center gap-1 text-sm text-amber-700 dark:text-amber-400">
                      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {doc.warnings.length} research note{doc.warnings.length > 1 ? "s" : ""}
                    </p>
                  )}
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-4 text-sm">
                  {kit ? (
                    <>
                      <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted">
                        <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                          {coveredPct}% reqs
                        </span>
                        <span>·</span>
                        <span>{kit.questions.length} questions</span>
                        <span>·</span>
                        <span>{kit.flashcards.length} cards</span>
                      </div>

                      <Link
                        href={`/kits/${doc._id}`}
                        className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline"
                      >
                        Open Studio
                        <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </>
                  ) : (
                    <span className="font-mono text-xs capitalize text-muted">
                      {doc.progress.stage.replace(/_/g, " ")}...
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete this prep dossier?"
        description="All generated questions, flashcards, STAR stories, and mock coaching attempts in this dossier will be permanently deleted."
        confirmLabel="Delete Dossier"
        destructive
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}

function StatusBadge({
  status,
  percent,
}: {
  status: KitDocument["status"];
  percent: number;
}) {
  if (status === "completed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        Ready
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
        Failed
      </span>
    );
  }
  if (status === "running") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        Researching {percent}%
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-elevated px-2.5 py-0.5 text-xs font-semibold text-ink-secondary">
      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
      Queued
    </span>
  );
}
