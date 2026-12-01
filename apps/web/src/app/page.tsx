"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { apiFetch } from "@/lib/api";
import type { KitDocument } from "@/lib/types";

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [kits, setKits] = useState<KitDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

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

  // Poll lightly if any kit is currently running/queued
  useEffect(() => {
    const hasActive = kits.some((k) => k.status === "queued" || k.status === "running");
    if (!hasActive) return;
    const timer = setInterval(() => void loadKits(), 4000);
    return () => clearInterval(timer);
  }, [kits, loadKits]);

  const handleDelete = async (id: string) => {
    const prev = kits;
    setKits((curr) => curr.filter((k) => k._id !== id));
    try {
      await apiFetch(`/api/kits/${id}`, { method: "DELETE" });
    } catch {
      setKits(prev);
    }
  };

  if (authLoading || (!user && loading)) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Interview Prep Kits
          </h1>
          <p className="text-sm text-slate-600">
            Research-backed questions, flashcards, and schedules tailored to each role.
          </p>
        </div>

        <Link
          href="/new"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
        >
          <Plus className="h-4 w-4" />
          Create New Kit
        </Link>
      </div>

      {kits.length > 0 && (
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            aria-label="Filter kits"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by company or role..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          />
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white p-5"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <h2 className="text-base font-semibold text-slate-900">
            {kits.length === 0 ? "No interview prep kits yet" : "No matching kits found"}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {kits.length === 0
              ? "Paste a job description and company website, or upload a batch file to get started."
              : "Try clearing your search filter."}
          </p>
          {kits.length === 0 && (
            <Link
              href="/new"
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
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
                className="group relative flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 hover:shadow"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <StatusBadge status={doc.status} percent={doc.progress.percent} />
                    <button
                      type="button"
                      aria-label="Delete kit"
                      onClick={() => void handleDelete(doc._id)}
                      className="rounded-md p-1 text-slate-400 opacity-70 hover:bg-red-50 hover:text-red-600 hover:opacity-100 focus:opacity-100 focus:outline-none focus:ring-2 focus:ring-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <Link href={`/kits/${doc._id}`} className="mt-3 block focus:outline-none">
                    <h2 className="line-clamp-1 text-base font-semibold text-slate-900 group-hover:text-indigo-600">
                      {kit?.role.title || "Preparing Role Analysis..."}
                    </h2>
                    <p className="mt-0.5 line-clamp-1 text-sm font-medium text-slate-600">
                      {kit?.source.company || doc.input.company_url}
                    </p>
                  </Link>

                  {doc.status === "failed" && doc.error && (
                    <p className="mt-2 line-clamp-2 text-xs text-red-600">
                      {doc.error.message}
                    </p>
                  )}

                  {doc.warnings.length > 0 && doc.status === "completed" && (
                    <p className="mt-2 inline-flex items-center gap-1 text-xs text-amber-700">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      {doc.warnings.length} research note{doc.warnings.length > 1 ? "s" : ""}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {doc.input.days} day{doc.input.days === 1 ? "" : "s"}
                  </span>

                  {kit ? (
                    <span className="font-medium text-emerald-700">
                      {coveredPct}% req coverage · {kit.questions.length} Qs
                    </span>
                  ) : (
                    <span>{doc.progress.stage.replace(/_/g, " ")}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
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
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Ready
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">
        <XCircle className="h-3.5 w-3.5" />
        Failed
      </span>
    );
  }
  if (status === "running") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Researching {percent}%
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
      <Clock className="h-3.5 w-3.5" />
      Queued
    </span>
  );
}
