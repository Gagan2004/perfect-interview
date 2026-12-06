"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookMarked,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  Command,
  Compass,
  Flame,
  GraduationCap,
  Layers,
  ListChecks,
  Loader2,
  MessageSquare,
  MessageSquareCode,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { ReadinessRing } from "@/components/ReadinessRing";
import { useToast } from "@/components/ToastContext";
import { CommandPalette } from "@/components/kit/CommandPalette";
import { CompanyBriefSection } from "@/components/kit/CompanyBriefSection";
import { FlashcardsSection } from "@/components/kit/FlashcardsSection";
import { LiveProgressPanel } from "@/components/kit/LiveProgressPanel";
import { MockInterviewSection } from "@/components/kit/MockInterviewSection";
import { PlaybookSection } from "@/components/kit/PlaybookSection";
import { PracticeModeSection } from "@/components/kit/PracticeModeSection";
import { QuestionBankSection } from "@/components/kit/QuestionBankSection";
import { RoleRequirementsSection } from "@/components/kit/RoleRequirementsSection";
import { ScheduleSection } from "@/components/kit/ScheduleSection";
import { StoryBankSection, type StoryFeedbackResponse } from "@/components/kit/StoryBankSection";
import { WeakSpotsAndPrintSection } from "@/components/kit/WeakSpotsAndPrintSection";
import { apiFetch, ApiError } from "@/lib/api";
import { computeKitReadiness } from "@/lib/readiness";
import type {
  Flashcard,
  KitBuilderMeta,
  KitData,
  KitDocument,
  MockAttemptEntry,
  Question,
  QuestionCategory,
  StarStoryEntry,
} from "@/lib/types";

type ActiveTab =
  | "brief"
  | "playbook"
  | "requirements"
  | "schedule"
  | "questions"
  | "stories"
  | "flashcards"
  | "mock"
  | "practice"
  | "readiness";

const NAV_GROUPS: Array<{
  group: "Understand" | "Prepare" | "Practice";
  items: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}> = [
  {
    group: "Understand",
    items: [
      { id: "brief", label: "Company Dossier", icon: BookOpen },
      { id: "playbook", label: "Role Playbook", icon: Compass },
      { id: "requirements", label: "Requirements", icon: ListChecks },
    ],
  },
  {
    group: "Prepare",
    items: [
      { id: "schedule", label: "Study Schedule", icon: Calendar },
      { id: "questions", label: "Question Bank", icon: MessageSquare },
      { id: "stories", label: "STAR Stories", icon: BookMarked },
      { id: "flashcards", label: "Flashcards", icon: Layers },
    ],
  },
  {
    group: "Practice",
    items: [
      { id: "mock", label: "Mock Coach", icon: MessageSquareCode },
      { id: "practice", label: "Flashcard Drill", icon: GraduationCap },
      { id: "readiness", label: "Readiness & Print", icon: Flame },
    ],
  },
];

export default function KitWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { pushToast } = useToast();

  const [kitDoc, setKitDoc] = useState<KitDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>("brief");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [regeneratingBrief, setRegeneratingBrief] = useState(false);
  const [regeneratingCat, setRegeneratingCat] = useState<QuestionCategory | null>(null);
  const [regeneratingSched, setRegeneratingSched] = useState(false);
  const [regeneratingPlaybook, setRegeneratingPlaybook] = useState(false);
  const [selectedMockQId, setSelectedMockQId] = useState<string | null>(null);
  const [weakSpotsOnly, setWeakSpotsOnly] = useState(false);

  const pendingPatchRef = useRef<Record<string, unknown>>({});
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchKit = useCallback(async () => {
    try {
      const res = await apiFetch<{ kitDoc: KitDocument }>(`/api/kits/${id}`);
      setKitDoc(res.kitDoc);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load kit.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!authLoading && user) {
      void fetchKit();
    }
  }, [authLoading, user, fetchKit]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const flushPatch = useCallback(async () => {
    const payload = pendingPatchRef.current;
    if (Object.keys(payload).length === 0) return;
    pendingPatchRef.current = {};

    setSaveState("saving");
    setSaveError(null);
    try {
      const res = await apiFetch<{ kitDoc: KitDocument }>(`/api/kits/${id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      setKitDoc((current) => {
        if (Object.keys(pendingPatchRef.current).length > 0 && current) {
          return { ...res.kitDoc, kit: current.kit, meta: current.meta };
        }
        return res.kitDoc;
      });
      setSaveState("saved");
    } catch (err) {
      setSaveState("error");
      setSaveError(err instanceof ApiError ? err.message : "Failed to save changes.");
    }
  }, [id]);

  const schedulePatch = useCallback(
    (patch: Record<string, unknown>, immediate = false) => {
      pendingPatchRef.current = { ...pendingPatchRef.current, ...patch };
      setSaveState("saving");
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (immediate) {
        void flushPatch();
      } else {
        saveTimerRef.current = setTimeout(() => void flushPatch(), 650);
      }
    },
    [flushPatch]
  );

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const readiness = useMemo(() => {
    if (!kitDoc?.kit) return { readinessScore: 0, weakSpots: [] };
    return computeKitReadiness(kitDoc.kit, kitDoc.meta);
  }, [kitDoc]);

  if (authLoading || loading) {
    return (
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="h-96 animate-pulse rounded-2xl bg-elevated lg:col-span-3" />
        <div className="h-96 animate-pulse rounded-2xl bg-elevated lg:col-span-9" />
      </div>
    );
  }

  if (error || !kitDoc) {
    return (
      <div className="surface-card mx-auto max-w-xl border-rose-500/30 p-6 text-center">
        <p className="text-sm font-medium text-rose-600 dark:text-rose-400">
          {error || "Kit not found."}
        </p>
        <Link
          href="/"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to dossiers
        </Link>
      </div>
    );
  }

  if (kitDoc.status !== "completed" || !kitDoc.kit) {
    return (
      <div className="space-y-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Dossiers
        </Link>
        <LiveProgressPanel
          kitDoc={kitDoc}
          onRefresh={fetchKit}
          onRetryNew={() => router.push("/new")}
        />
      </div>
    );
  }

  const kit: KitData = kitDoc.kit;
  const meta: KitBuilderMeta | null = kitDoc.meta;

  const badgeCountForTab = (tabId: ActiveTab): string | null => {
    switch (tabId) {
      case "requirements":
        return String(kit.role.requirements.length);
      case "schedule":
        return `${kit.schedule.days_available}d`;
      case "questions":
        return String(kit.questions.length);
      case "stories":
        return String(meta?.storyBank?.length ?? 0);
      case "flashcards":
        return String(kit.flashcards.length);
      case "readiness":
        return `${readiness.readinessScore}%`;
      default:
        return null;
    }
  };

  const updateLocalKit = (
    updater: (
      prev: KitData,
      prevMeta: KitBuilderMeta | null
    ) => { kit: KitData; meta: KitBuilderMeta | null }
  ) => {
    setKitDoc((curr) => {
      if (!curr || !curr.kit) return curr;
      const updated = updater(curr.kit, curr.meta);
      return { ...curr, kit: updated.kit, meta: updated.meta };
    });
  };

  const handleUpdateBrief = (patch: Partial<KitData["company_brief"]>) => {
    updateLocalKit((prev, prevMeta) => ({
      kit: { ...prev, company_brief: { ...prev.company_brief, ...patch } },
      meta: prevMeta
        ? {
            ...prevMeta,
            companyBrief: {
              ...prevMeta.companyBrief,
              edited: true,
              updatedAt: new Date().toISOString(),
            },
          }
        : null,
    }));
    schedulePatch({
      company_brief: {
        ...((pendingPatchRef.current.company_brief as Record<string, unknown>) ?? {}),
        ...patch,
      },
    });
  };

  const handleToggleBriefPin = (pinned: boolean) => {
    updateLocalKit((prev, prevMeta) => ({
      kit: prev,
      meta: prevMeta
        ? { ...prevMeta, companyBrief: { ...prevMeta.companyBrief, pinned } }
        : null,
    }));
    schedulePatch({ company_brief: { pinned } }, true);
    pushToast({
      message: pinned ? "Company brief pinned" : "Company brief unpinned",
      variant: "info",
    });
  };

  const handleRegenerateBrief = async (forcePinned = false) => {
    await flushPatch();
    setRegeneratingBrief(true);
    setSaveError(null);
    try {
      const res = await apiFetch<{ kitDoc: KitDocument }>(`/api/kits/${id}/regenerate`, {
        method: "POST",
        body: JSON.stringify({ section: "company_brief", forcePinnedBrief: forcePinned }),
      });
      setKitDoc(res.kitDoc);
      setSaveState("saved");
      pushToast({ message: "Company brief regenerated", variant: "success" });
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Failed to regenerate brief.");
      pushToast({ message: "Failed to regenerate brief", variant: "error" });
    } finally {
      setRegeneratingBrief(false);
    }
  };

  const handleChangeQuestions = (
    nextQuestions: Question[],
    overrides?: Record<string, Partial<{ origin: "generated" | "user"; edited: boolean; pinned: boolean }>>
  ) => {
    updateLocalKit((prev, prevMeta) => {
      const nextMeta = prevMeta ? { ...prevMeta, questions: { ...prevMeta.questions } } : null;
      if (nextMeta && overrides) {
        for (const [qId, ov] of Object.entries(overrides)) {
          nextMeta.questions[qId] = {
            origin: ov.origin ?? nextMeta.questions[qId]?.origin ?? "user",
            edited: ov.edited ?? true,
            pinned: ov.pinned ?? true,
            order: nextQuestions.findIndex((q) => q.id === qId),
            updatedAt: new Date().toISOString(),
          };
        }
      }
      return {
        kit: { ...prev, questions: nextQuestions },
        meta: nextMeta,
      };
    });
    schedulePatch({
      questions: nextQuestions,
      ...(overrides ? { questionMetaOverrides: overrides } : {}),
    });
  };

  const handleToggleQuestionPin = (questionId: string, pinned: boolean) => {
    updateLocalKit((prev, prevMeta) => {
      if (!prevMeta) return { kit: prev, meta: null };
      const existing = prevMeta.questions?.[questionId];
      return {
        kit: prev,
        meta: {
          ...prevMeta,
          questions: {
            ...prevMeta.questions,
            [questionId]: {
              ...(existing ?? { origin: "generated", edited: false, order: 0 }),
              pinned,
              updatedAt: new Date().toISOString(),
            },
          },
        },
      };
    });
    schedulePatch({ questionMetaOverrides: { [questionId]: { pinned } } }, true);
  };

  const handleRegenerateCategory = async (category: QuestionCategory) => {
    await flushPatch();
    setRegeneratingCat(category);
    setSaveError(null);
    try {
      const res = await apiFetch<{ kitDoc: KitDocument }>(`/api/kits/${id}/regenerate`, {
        method: "POST",
        body: JSON.stringify({ section: "questions", category }),
      });
      setKitDoc(res.kitDoc);
      setSaveState("saved");
      pushToast({ message: `Regenerated ${category} questions`, variant: "success" });
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Failed to regenerate category.");
      pushToast({ message: `Failed to regenerate ${category}`, variant: "error" });
    } finally {
      setRegeneratingCat(null);
    }
  };

  const handleChangeFlashcards = (
    nextFlashcards: Flashcard[],
    overrides?: Record<string, Partial<{ origin: "generated" | "user"; edited: boolean; pinned: boolean }>>
  ) => {
    updateLocalKit((prev, prevMeta) => {
      const nextMeta = prevMeta ? { ...prevMeta, flashcards: { ...prevMeta.flashcards } } : null;
      if (nextMeta && overrides) {
        for (const [fId, ov] of Object.entries(overrides)) {
          nextMeta.flashcards[fId] = {
            origin: ov.origin ?? nextMeta.flashcards[fId]?.origin ?? "user",
            edited: ov.edited ?? true,
            pinned: ov.pinned ?? true,
            order: nextFlashcards.findIndex((f) => f.id === fId),
            updatedAt: new Date().toISOString(),
          };
        }
      }
      return {
        kit: { ...prev, flashcards: nextFlashcards },
        meta: nextMeta,
      };
    });
    schedulePatch({
      flashcards: nextFlashcards,
      ...(overrides ? { flashcardMetaOverrides: overrides } : {}),
    });
  };

  const handleToggleFlashcardPin = (flashcardId: string, pinned: boolean) => {
    updateLocalKit((prev, prevMeta) => {
      if (!prevMeta) return { kit: prev, meta: null };
      const existing = prevMeta.flashcards?.[flashcardId];
      return {
        kit: prev,
        meta: {
          ...prevMeta,
          flashcards: {
            ...prevMeta.flashcards,
            [flashcardId]: {
              ...(existing ?? { origin: "generated", edited: false, order: 0 }),
              pinned,
              updatedAt: new Date().toISOString(),
            },
          },
        },
      };
    });
    schedulePatch({ flashcardMetaOverrides: { [flashcardId]: { pinned } } }, true);
  };

  const handleReallocateDays = async (days: number) => {
    await flushPatch();
    setRegeneratingSched(true);
    setSaveError(null);
    try {
      const res = await apiFetch<{ kitDoc: KitDocument }>(`/api/kits/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ days_available: days, reallocate_schedule: true }),
      });
      setKitDoc(res.kitDoc);
      setSaveState("saved");
      pushToast({ message: `Schedule reallocated to ${days} day(s)`, variant: "success" });
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Failed to reallocate schedule.");
      pushToast({ message: "Failed to reallocate schedule", variant: "error" });
    } finally {
      setRegeneratingSched(false);
    }
  };

  const handleRecordConfidence = async (flashcardId: string, confidence: 1 | 2 | 3) => {
    const res = await apiFetch<{ practice: KitBuilderMeta["practice"] }>(
      `/api/kits/${id}/practice`,
      {
        method: "POST",
        body: JSON.stringify({ flashcardId, confidence }),
      }
    );
    updateLocalKit((prev, prevMeta) => ({
      kit: prev,
      meta: prevMeta ? { ...prevMeta, practice: res.practice } : null,
    }));
  };

  const handleGeneratePlaybook = async () => {
    await flushPatch();
    setRegeneratingPlaybook(true);
    setSaveError(null);
    try {
      const res = await apiFetch<{ kitDoc: KitDocument }>(`/api/kits/${id}/regenerate`, {
        method: "POST",
        body: JSON.stringify({ section: "playbook" }),
      });
      setKitDoc(res.kitDoc);
      setSaveState("saved");
      pushToast({ message: "Role Playbook generated", variant: "success" });
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Failed to generate playbook.");
      pushToast({ message: "Failed to generate playbook", variant: "error" });
    } finally {
      setRegeneratingPlaybook(false);
    }
  };

  const handleSubmitMockAnswer = async (payload: {
    questionId: string;
    answer: string;
    followUpQuestion?: string;
    followUpAnswer?: string;
  }): Promise<MockAttemptEntry> => {
    const res = await apiFetch<{
      entry: MockAttemptEntry;
      mockAttempts: Record<string, MockAttemptEntry[]>;
    }>(`/api/kits/${id}/mock-evaluate`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    updateLocalKit((prev, prevMeta) => ({
      kit: prev,
      meta: prevMeta ? { ...prevMeta, mockAttempts: res.mockAttempts } : null,
    }));
    pushToast({
      message: `Evaluated (${res.entry.score}/5 — ${res.entry.verdict})`,
      variant: "success",
    });
    return res.entry;
  };

  const handleChangeStories = (stories: StarStoryEntry[]) => {
    updateLocalKit((prev, prevMeta) => ({
      kit: prev,
      meta: prevMeta ? { ...prevMeta, storyBank: stories } : null,
    }));
    schedulePatch({ storyBank: stories });
  };

  const handleCritiqueStory = async (story: {
    title: string;
    context: string;
    situation: string;
    task: string;
    action: string;
    result: string;
  }): Promise<StoryFeedbackResponse> => {
    const res = await apiFetch<{ feedback: StoryFeedbackResponse }>(
      `/api/kits/${id}/stories/feedback`,
      {
        method: "POST",
        body: JSON.stringify(story),
      }
    );
    return res.feedback;
  };

  const activeNavMeta = NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === activeTab);

  // Determine contextual recommended next action
  const mockCount = Object.values(meta?.mockAttempts ?? {}).reduce((s, l) => s + l.length, 0);
  const storyCount = meta?.storyBank?.length ?? 0;

  return (
    <div className="space-y-5">
      {/* Mobile Studio Header & Switcher (< lg) */}
      <div className="no-print space-y-3 lg:hidden">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Dossiers
          </Link>

          <div className="flex items-center gap-2 text-xs">
            {saveState === "saving" && (
              <span className="inline-flex items-center gap-1 text-muted">
                <Loader2 className="h-3 w-3 animate-spin" />
                Saving
              </span>
            )}
            {saveState === "saved" && (
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                <Check className="h-3 w-3" />
                Saved
              </span>
            )}
          </div>
        </div>

        <div className="surface-card flex items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <h1 className="truncate font-display text-lg font-semibold tracking-tight text-ink">
              {kit.role.title}
            </h1>
            <p className="truncate text-sm text-muted">
              {kit.source.company} · {kit.schedule.days_available}d plan
            </p>
          </div>
          <ReadinessRing percent={readiness.readinessScore} size={42} />
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          className="surface-card flex min-h-[44px] w-full items-center justify-between px-4 py-2.5 text-sm font-semibold text-ink"
        >
          <span className="inline-flex items-center gap-2">
            {activeNavMeta && <activeNavMeta.icon className="h-4 w-4 text-accent" />}
            {activeNavMeta?.label}
          </span>
          <ChevronDown
            className={`h-4 w-4 text-muted transition-transform ${
              mobileMenuOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {mobileMenuOpen && (
          <div className="surface-card space-y-3 p-3">
            {NAV_GROUPS.map((grp) => (
              <div key={grp.group}>
                <p className="px-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {grp.group}
                </p>
                <div className="mt-1 grid grid-cols-2 gap-1.5">
                  {grp.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`flex min-h-[40px] items-center justify-between rounded-xl px-2.5 py-2 text-sm font-medium ${
                          active
                            ? "bg-accent-solid text-white"
                            : "bg-elevated/60 text-ink-secondary"
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Desktop Studio Workbench Layout */}
      <div className="grid items-start gap-7 lg:grid-cols-12">
        <aside className="no-print hidden lg:sticky lg:top-20 lg:col-span-3 lg:block">
          <div className="surface-card space-y-5 p-4">
            <div className="space-y-3 border-b border-subtle pb-4">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                All Dossiers
              </Link>

              <div className="flex items-start justify-between gap-2.5">
                <div className="min-w-0">
                  <h1 className="font-display text-xl font-semibold leading-snug tracking-tight text-ink">
                    {kit.role.title}
                  </h1>
                  <p className="mt-0.5 text-[15px] font-medium text-ink-secondary">
                    {kit.source.company}
                  </p>
                  <p className="font-mono text-xs text-muted">{kit.source.location}</p>
                </div>
                <ReadinessRing percent={readiness.readinessScore} size={44} />
              </div>

              <div className="flex items-center justify-between text-xs">
                {saveState === "saving" ? (
                  <span className="inline-flex items-center gap-1 text-muted">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Saving...
                  </span>
                ) : saveState === "error" ? (
                  <span className="text-rose-600 dark:text-rose-400">
                    {saveError || "Save error"}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                    <Check className="h-3.5 w-3.5" />
                    Synced
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setPaletteOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-subtle bg-elevated px-2 py-0.5 font-mono text-[11px] font-medium text-muted hover:text-ink"
                >
                  <Command className="h-2.5 w-2.5" aria-hidden="true" />
                  <span>Ctrl+K</span>
                </button>
              </div>
            </div>

            <nav aria-label="Studio sections" className="space-y-4">
              {NAV_GROUPS.map((grp) => (
                <div key={grp.group}>
                  <p className="px-2.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {grp.group}
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    {grp.items.map((item) => {
                      const Icon = item.icon;
                      const active = activeTab === item.id;
                      const count = badgeCountForTab(item.id);
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => setActiveTab(item.id)}
                            className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[15px] font-medium transition ${
                              active
                                ? "bg-accent-soft font-semibold text-accent"
                                : "text-ink-secondary hover:bg-elevated hover:text-ink"
                            }`}
                          >
                            <span className="inline-flex items-center gap-2 truncate">
                              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                              <span className="truncate">{item.label}</span>
                            </span>
                            {count && (
                              <span className="font-mono text-xs text-muted">{count}</span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </nav>
          </div>
        </aside>

        {/* Main Studio Content */}
        <div className="min-w-0 space-y-5 lg:col-span-9">
          {!kit.playbook ? (
            <div className="no-print surface-card flex flex-wrap items-center justify-between gap-3 border-accent/30 bg-accent-soft/50 px-5 py-4 text-sm">
              <div>
                <p className="font-semibold text-ink">
                  Recommended Next Step: Generate Role Playbook
                </p>
                <p className="mt-0.5 text-ink-secondary">
                  Add expected interview rounds, curated study resources, and grounded questions
                  to ask interviewers without altering your edits.
                </p>
              </div>
              <button
                type="button"
                disabled={regeneratingPlaybook}
                onClick={() => void handleGeneratePlaybook()}
                className="btn-primary min-h-[38px] px-3.5 text-sm"
              >
                {regeneratingPlaybook ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Generate Playbook
              </button>
            </div>
          ) : (
            activeTab === "brief" &&
            (storyCount === 0 || mockCount === 0) && (
              <div className="no-print surface-inset flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                <span className="text-ink-secondary">
                  <strong className="text-ink">Next Practical Step:</strong>{" "}
                  {mockCount === 0
                    ? "Test your first written answer against the interviewer rubric in Mock Coach."
                    : "Map your first personal project story in STAR Stories."}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab(mockCount === 0 ? "mock" : "stories")}
                  className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
                >
                  {mockCount === 0 ? "Open Mock Coach" : "Open STAR Stories"}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )
          )}

          {activeTab === "brief" && (
            <CompanyBriefSection
              kit={kit}
              meta={meta}
              warnings={kitDoc.warnings}
              regenerating={regeneratingBrief}
              onUpdateBrief={handleUpdateBrief}
              onTogglePin={handleToggleBriefPin}
              onRegenerate={(forcePinned) => void handleRegenerateBrief(forcePinned)}
            />
          )}

          {activeTab === "playbook" && (
            <PlaybookSection
              kit={kit}
              regenerating={regeneratingPlaybook}
              onGeneratePlaybook={() => void handleGeneratePlaybook()}
            />
          )}

          {activeTab === "requirements" && <RoleRequirementsSection kit={kit} />}

          {activeTab === "questions" && (
            <QuestionBankSection
              kit={kit}
              meta={meta}
              regeneratingCategory={regeneratingCat}
              onChangeQuestions={handleChangeQuestions}
              onTogglePin={handleToggleQuestionPin}
              onRegenerateCategory={(cat) => void handleRegenerateCategory(cat)}
              onPracticeInMockCoach={(qId) => {
                setSelectedMockQId(qId);
                setActiveTab("mock");
              }}
            />
          )}

          {activeTab === "mock" && (
            <MockInterviewSection
              kit={kit}
              meta={meta}
              selectedQuestionId={selectedMockQId}
              onSelectQuestion={setSelectedMockQId}
              onSubmitAnswer={handleSubmitMockAnswer}
            />
          )}

          {activeTab === "stories" && (
            <StoryBankSection
              kit={kit}
              meta={meta}
              onChangeStories={handleChangeStories}
              onCritiqueStory={handleCritiqueStory}
            />
          )}

          {activeTab === "flashcards" && (
            <FlashcardsSection
              kit={kit}
              meta={meta}
              onChangeFlashcards={handleChangeFlashcards}
              onTogglePin={handleToggleFlashcardPin}
            />
          )}

          {activeTab === "schedule" && (
            <ScheduleSection
              kitId={kitDoc._id}
              kit={kit}
              regenerating={regeneratingSched}
              onReallocateDays={(days) => void handleReallocateDays(days)}
            />
          )}

          {activeTab === "practice" && (
            <PracticeModeSection
              kit={kit}
              meta={meta}
              weakSpotsOnly={weakSpotsOnly}
              onToggleWeakSpotsOnly={setWeakSpotsOnly}
              onRecordConfidence={handleRecordConfidence}
            />
          )}

          {activeTab === "readiness" && (
            <WeakSpotsAndPrintSection
              kit={kit}
              meta={meta}
              onDrillWeakSpots={() => {
                setWeakSpotsOnly(true);
                setActiveTab("practice");
              }}
            />
          )}
        </div>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        kit={kit}
        sectionActions={NAV_GROUPS.flatMap((g) =>
          g.items.map((item) => ({
            id: item.id,
            label: item.label,
            group: g.group,
            onSelect: () => setActiveTab(item.id),
          }))
        )}
        onJumpToMockQuestion={(qId) => {
          setSelectedMockQId(qId);
          setActiveTab("mock");
        }}
        onPrint={() => {
          setActiveTab("readiness");
          setTimeout(() => window.print(), 150);
        }}
      />
    </div>
  );
}
