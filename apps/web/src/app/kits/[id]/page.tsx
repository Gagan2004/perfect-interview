"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookMarked,
  BookOpen,
  Calendar,
  Check,
  Compass,
  Flame,
  GraduationCap,
  Layers,
  ListChecks,
  Loader2,
  MessageSquare,
  MessageSquareCode,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { useToast } from "@/components/ToastContext";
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
  | "questions"
  | "mock"
  | "stories"
  | "flashcards"
  | "schedule"
  | "practice"
  | "readiness";

const TABS: Array<{
  id: ActiveTab;
  label: string;
  group: "Research" | "Build" | "Practice";
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "brief", label: "Company Brief", group: "Research", icon: BookOpen },
  { id: "playbook", label: "Role Playbook", group: "Research", icon: Compass },
  { id: "requirements", label: "Role & Coverage", group: "Research", icon: ListChecks },
  { id: "questions", label: "Question Bank", group: "Build", icon: MessageSquare },
  { id: "flashcards", label: "Flashcards", group: "Build", icon: Layers },
  { id: "schedule", label: "Schedule", group: "Build", icon: Calendar },
  { id: "mock", label: "Mock Coach", group: "Practice", icon: MessageSquareCode },
  { id: "stories", label: "STAR Stories", group: "Practice", icon: BookMarked },
  { id: "practice", label: "Flashcard Drill", group: "Practice", icon: GraduationCap },
  { id: "readiness", label: "Weak Spots & Print", group: "Practice", icon: Flame },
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

  if (authLoading || loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 animate-pulse rounded-lg bg-elevated" />
        <div className="h-12 w-full animate-pulse rounded-xl bg-elevated" />
        <div className="surface-card h-64 animate-pulse" />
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
          Back to dashboard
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
          Back to My Kits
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
      const existing = prevMeta.questions[questionId];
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
      const existing = prevMeta.flashcards[flashcardId];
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

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            All Kits
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {kit.role.title}
          </h1>
          <p className="mt-0.5 text-sm text-ink-secondary">
            {kit.source.company} · {kit.source.location} · {kit.questions.length} questions ·{" "}
            {kit.flashcards.length} flashcards · {kit.schedule.days_available}-day plan
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {saveState === "saving" && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-elevated px-3 py-1.5 font-medium text-ink-secondary">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Saving changes...
            </span>
          )}
          {saveState === "saved" && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              All changes saved
            </span>
          )}
          {saveError && (
            <span className="rounded-full bg-rose-500/15 px-3 py-1.5 font-medium text-rose-700 dark:text-rose-300">
              {saveError}
            </span>
          )}
        </div>
      </div>

      <nav
        aria-label="Kit sections"
        className="no-print flex gap-1.5 overflow-x-auto border-b border-subtle pb-3"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? "bg-accent-solid text-white shadow-sm"
                  : "border border-subtle bg-surface text-ink-secondary hover:bg-elevated hover:text-ink"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {!kit.playbook && (
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/30 bg-accent-soft/60 px-4 py-3 text-xs text-ink">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <span>
              Want expected interview rounds, curated study resources, and smart questions to ask
              the interviewer?
            </span>
          </div>
          <button
            type="button"
            disabled={regeneratingPlaybook}
            onClick={() => void handleGeneratePlaybook()}
            className="btn-primary min-h-[38px] px-3.5 text-xs"
          >
            {regeneratingPlaybook ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Generate Role Playbook
          </button>
        </div>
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
  );
}
