export type RequirementKind = "technical" | "behavioural" | "domain";
export type RequirementPriority = "must" | "nice";
export type QuestionCategory = "technical" | "behavioural" | "system-design" | "company-fit";

export interface Requirement {
  id: string;
  text: string;
  kind: RequirementKind;
  priority: RequirementPriority;
}

export interface Question {
  id: string;
  requirement_ids: string[];
  category: QuestionCategory;
  prompt: string;
  answer_outline: string;
  difficulty: 1 | 2 | 3;
}

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  requirement_ids: string[];
}

export interface ScheduleDay {
  day: number;
  focus: string;
  question_ids: string[];
  minutes: number;
}

export interface KitData {
  source: {
    company: string;
    company_url: string;
    role: string;
    location: string;
    jd_chars: number;
    researched_at: string;
    pages_used: string[];
    research_warnings?: string[];
    thin_jd?: boolean;
  };
  company_brief: {
    summary: string;
    what_they_do: string;
    sources: string[];
    hiring_process?: string;
    public_discussion?: string;
  };
  role: {
    title: string;
    seniority: string;
    responsibilities: string[];
    requirements: Requirement[];
  };
  questions: Question[];
  flashcards: Flashcard[];
  schedule: {
    days_available: number;
    days: ScheduleDay[];
  };
  coverage: {
    uncovered_requirement_ids: string[];
    passes: number;
  };
}

export interface ItemProvenance {
  origin: "generated" | "user";
  edited: boolean;
  pinned: boolean;
  order: number;
  updatedAt: string;
}

export interface PracticeEntry {
  confidence: 1 | 2 | 3;
  attempts: number;
  lastPracticedAt: string;
  nextDueAt: string;
}

export interface KitBuilderMeta {
  companyBrief: {
    origin: "generated" | "user";
    edited: boolean;
    pinned: boolean;
    updatedAt: string;
  };
  questions: Record<string, ItemProvenance>;
  flashcards: Record<string, ItemProvenance>;
  practice: Record<string, PracticeEntry>;
}

export interface KitDocument {
  _id: string;
  userId: string;
  status: "queued" | "running" | "completed" | "failed";
  input: {
    jd?: string;
    company_url: string;
    days: number;
  };
  progress: {
    stage: string;
    percent: number;
    message: string;
    history: Array<{ stage: string; percent: number; message: string; at: string }>;
  };
  kit: KitData | null;
  meta: KitBuilderMeta | null;
  warnings: string[];
  error: { code: string; message: string } | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface UserInfo {
  id: string;
  email: string;
  name: string;
}
