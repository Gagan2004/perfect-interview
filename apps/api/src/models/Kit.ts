import mongoose, { Schema, type Document, type Types } from "mongoose";
import type { Kit } from "@trao/core";

export type ItemOrigin = "generated" | "user";

export interface ItemProvenance {
  origin: ItemOrigin;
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
    origin: ItemOrigin;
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

export interface ProgressHistoryEntry {
  stage: string;
  percent: number;
  message: string;
  at: string;
}

export interface KitDoc extends Document {
  userId: Types.ObjectId;
  status: "queued" | "running" | "completed" | "failed";
  input: {
    jd: string;
    company_url: string;
    days: number;
  };
  submissionHash: string;
  progress: {
    stage: string;
    percent: number;
    message: string;
    history: ProgressHistoryEntry[];
  };
  kit: Kit | null;
  meta: KitBuilderMeta | null;
  warnings: string[];
  error: { code: string; message: string } | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

const KitSchema = new Schema<KitDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    status: {
      type: String,
      enum: ["queued", "running", "completed", "failed"],
      default: "queued",
      index: true,
    },
    input: {
      jd: { type: String, required: true },
      company_url: { type: String, required: true },
      days: { type: Number, required: true },
    },
    submissionHash: { type: String, required: true, index: true },
    progress: {
      stage: { type: String, default: "queued" },
      percent: { type: Number, default: 0 },
      message: { type: String, default: "Queued for generation..." },
      history: { type: [Schema.Types.Mixed], default: [] },
    },
    kit: { type: Schema.Types.Mixed, default: null },
    meta: { type: Schema.Types.Mixed, default: null },
    warnings: { type: [String], default: [] },
    error: { type: Schema.Types.Mixed, default: null },
    version: { type: Number, default: 1 },
  },
  { timestamps: true, minimize: false }
);

export const KitModel =
  (mongoose.models.Kit as mongoose.Model<KitDoc> | undefined) ??
  mongoose.model<KitDoc>("Kit", KitSchema);
