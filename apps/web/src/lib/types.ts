export type RequirementKind = "technical" | "behavioural" | "domain";
export type RequirementPriority = "must" | "nice";
export type QuestionCategory = "technical" | "behavioural" | "system-design" | "company-fit";
export type DrillType =
  | "conceptual"
  | "coding"
  | "debugging"
  | "architecture"
  | "case-scoping"
  | "behavioural";
export type FlashcardType = "concept" | "tradeoff" | "company-fact" | "behavioral-cue";
export type RoleArchetype = "swe" | "fde-solutions" | "ml-ai" | "product-eng" | "general";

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
  drill_type?: DrillType;
  code_snippet?: string;
  rubric?: string[];
  follow_ups?: string[];
}

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  requirement_ids: string[];
  card_type?: FlashcardType;
}

export interface ScheduleDay {
  day: number;
  focus: string;
  question_ids: string[];
  minutes: number;
  study_tasks?: string[];
}

export interface Playbook {
  role_archetype: RoleArchetype;
  interview_rounds: Array<{
    round: string;
    format: string;
    duration_minutes: number;
    focus: string;
    inferred: boolean;
  }>;
  questions_to_ask: Array<{
    question: string;
    why_it_lands: string;
    target: "recruiter" | "hiring-manager" | "engineer";
  }>;
  study_resources: Array<{
    topic: string;
    requirement_ids: string[];
    action: string;
    resource_query: string;
    official_docs_url?: string;
  }>;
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
  playbook?: Playbook;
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

export interface StarStoryEntry {
  id: string;
  title: string;
  context: string;
  situation: string;
  task: string;
  action: string;
  result: string;
  requirement_ids: string[];
  updatedAt: string;
}

export interface MockAttemptEntry {
  id: string;
  answer: string;
  followUpPrompt?: string;
  followUpAnswer?: string;
  score: 1 | 2 | 3 | 4 | 5;
  verdict: "Strong Hire Signal" | "Needs Depth" | "Missing Key Signal";
  strengths: string[];
  gaps: string[];
  nextFollowUp: string;
  modelTip: string;
  createdAt: string;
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
  storyBank?: StarStoryEntry[];
  mockAttempts?: Record<string, MockAttemptEntry[]>;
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
