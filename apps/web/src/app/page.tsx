"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastContext";
import { apiFetch } from "@/lib/api";
import type { KitDocument } from "@/lib/types";

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const { pushToast } = useToast();
  const [kits, setKits] = useState<KitDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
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
      pushToast({ message: "Prep kit deleted", variant: "info" });
    } catch {
      setKits(prev);
      pushToast({ message: "Could not delete kit. Restored.", variant: "error" });
    }
  };

  if (authLoading || (!user && loading)) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-muted">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden="true" />
        Loading your workspace...
      </div>
    );
  }

  if (!user) return null;

  const filtered = kits.filter((item) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    const company = item.kit?.source.company.toLowerCase() ?? "";
    const role = item.kit?.role.title.toLowerCase() ?? "";
    const url = item.input.company_url.toLowerCase();
    return company.includes(q) || role.includes(q) || url.includes(q);
  });

  const readyKits = kits.filter((k) => k.status === "completed" && k.kit);
  const totalQuestions = readyKits.reduce((sum, k) => sum + (k.kit?.questions.length ?? 0), 0);
  const totalMockAttempts = readyKits.reduce(
    (sum, k) =>
      sum +
      Object.values(k.meta?.mockAttempts ?? {}).reduce((s, list) => s + list.length, 0),
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Interview Prep Kits
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Research-backed questions, mock coaching, STAR stories, and day-by-day study schedules.
          </p>
        </div>

        <Link href="/new" className="btn-primary shrink-0">
          <Plus className="h-4 w-4" aria-hidden="true" />
          Create New Kit
        </Link>
      </div>

      {kits.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="surface-card px-4 py-3.5">
            <p className="text-xs font-medium text-muted">Active Kits</p>
            <p className="mt-1 text-2xl font-bold text-ink">{kits.length}</p>
          </div>
          <div className="surface-card px-4 py-3.5">
            <p className="text-xs font-medium text-muted">Prepared Questions</p>
            <p className="mt-1 text-2xl font-bold text-ink">{totalQuestions}</p>
          </div>
          <div className="surface-card px-4 py-3.5">
            <p className="text-xs font-medium text-muted">Mock Coach Answers</p>
            <p className="mt-1 text-2xl font-bold text-ink">{totalMockAttempts}</p>
          </div>
        </div>
      )}

      {kits.length > 0 && (
        <div className="relative max-w-md">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Filter kits"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by company, role, or URL..."
            className="input-field pl-10"
          />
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
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="surface-card h-48 animate-pulse p-5">
              <div className="h-5 w-20 rounded-full bg-elevated" />
              <div className="mt-4 h-5 w-3/4 rounded bg-elevated" />
              <div className="mt-2 h-4 w-1/2 rounded bg-elevated" />
              <div className="mt-10 h-3 w-full rounded bg-elevated" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="surface-card border-dashed p-10 text-center">
          <Sparkles className="mx-auto h-8 w-8 text-accent" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-ink">
            {kits.length === 0 ? "No interview prep kits yet" : "No matching kits found"}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">
            {kits.length === 0
              ? "Paste a job description and company website, or upload a batch file to generate your first personalized kit."
              : "Try clearing or broadening your search filter."}
          </p>
          {kits.length === 0 && (
            <Link href="/new" className="btn-primary mt-5">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Build your first kit
            </Link>
          )}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((doc) => {
            const kit = doc.kit;
            const totalReqs = kit?.role.requirements.length ?? 0;
            const uncovered = kit?.coverage.uncovered_requirement_ids.length ?? 0;
            const coveredPct =
              totalReqs > 0 ? Math.round(((totalReqs - uncovered) / totalReqs) * 100) : 100;

            return (
              <div
                key={doc._id}
                className="surface-card group relative flex flex-col justify-between p-5 transition duration-200 hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <StatusBadge status={doc.status} percent={doc.progress.percent} />
                    <button
                      type="button"
                      aria-label={`Delete ${kit?.role.title || "kit"}`}
                      onClick={() => setConfirmDeleteId(doc._id)}
                      className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-muted transition hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <Link href={`/kits/${doc._id}`} className="mt-3 block rounded-lg">
                    <h2 className="line-clamp-1 text-base font-semibold text-ink group-hover:text-accent">
                      {kit?.role.title || "Preparing Role Analysis..."}
                    </h2>
                    <p className="mt-0.5 line-clamp-1 text-sm font-medium text-ink-secondary">
                      {kit?.source.company || doc.input.company_url}
                    </p>
                  </Link>

                  {doc.status === "failed" && doc.error && (
                    <p className="mt-2 line-clamp-2 text-xs text-rose-600 dark:text-rose-400">
                      {doc.error.message}
                    </p>
                  )}

                  {doc.warnings.length > 0 && doc.status === "completed" && (
                    <p className="mt-2 inline-flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {doc.warnings.length} research note{doc.warnings.length > 1 ? "s" : ""}
                    </p>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-subtle pt-3 text-xs text-muted">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    {doc.input.days} day{doc.input.days === 1 ? "" : "s"}
                  </span>

                  {kit ? (
                    <Link
                      href={`/kits/${doc._id}`}
                      className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                    >
                      {coveredPct}% coverage · {kit.questions.length} Qs
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  ) : (
                    <span className="capitalize">{doc.progress.stage.replace(/_/g, " ")}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete this prep kit?"
        description="All generated questions, flashcards, STAR stories, and mock coaching attempts in this kit will be permanently deleted."
        confirmLabel="Delete Kit"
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
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        Ready
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300">
        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
        Failed
      </span>
    );
  }
  if (status === "running") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        Researching {percent}%
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-elevated px-2.5 py-1 text-xs font-semibold text-ink-secondary">
      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
      Queued
    </span>
  );
}
