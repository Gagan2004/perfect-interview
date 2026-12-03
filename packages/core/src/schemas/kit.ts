import { z } from "zod";

export const RequirementKindSchema = z.enum(["technical", "behavioural", "domain"]);
export const RequirementPrioritySchema = z.enum(["must", "nice"]);
export const QuestionCategorySchema = z.enum([
  "technical",
  "behavioural",
  "system-design",
  "company-fit",
]);

export const SourceSchema = z.object({
  company: z.string(),
  company_url: z.string(),
  role: z.string(),
  location: z.string(),
  jd_chars: z.number().int().nonnegative(),
  researched_at: z.string(),
  pages_used: z.array(z.string()),
  research_warnings: z.array(z.string()).optional(),
  thin_jd: z.boolean().optional(),
});

export const CompanyBriefSchema = z.object({
  summary: z.string(),
  what_they_do: z.string(),
  sources: z.array(z.string()),
  hiring_process: z.string().optional(),
  public_discussion: z.string().optional(),
});

export const RequirementSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  kind: RequirementKindSchema,
  priority: RequirementPrioritySchema,
});

export const RoleSchema = z.object({
  title: z.string(),
  seniority: z.string(),
  responsibilities: z.array(z.string()),
  requirements: z.array(RequirementSchema),
});

export const DrillTypeSchema = z.enum([
  "conceptual",
  "coding",
  "debugging",
  "architecture",
  "case-scoping",
  "behavioural",
]);

export const QuestionSchema = z.object({
  id: z.string().min(1),
  requirement_ids: z.array(z.string().min(1)),
  category: QuestionCategorySchema,
  prompt: z.string().min(1),
  answer_outline: z.string().min(1),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  drill_type: DrillTypeSchema.optional(),
  code_snippet: z.string().optional(),
  rubric: z.array(z.string()).optional(),
  follow_ups: z.array(z.string()).optional(),
});

export const FlashcardTypeSchema = z.enum([
  "concept",
  "tradeoff",
  "company-fact",
  "behavioral-cue",
]);

export const FlashcardSchema = z.object({
  id: z.string().min(1),
  front: z.string().min(1),
  back: z.string().min(1),
  requirement_ids: z.array(z.string().min(1)),
  card_type: FlashcardTypeSchema.optional(),
});

export const ScheduleDaySchema = z.object({
  day: z.number().int().positive(),
  focus: z.string().min(1),
  question_ids: z.array(z.string().min(1)),
  minutes: z.number().int().nonnegative(),
  study_tasks: z.array(z.string()).optional(),
});

export const ScheduleSchema = z.object({
  days_available: z.number().int().positive(),
  days: z.array(ScheduleDaySchema),
});

export const CoverageSchema = z.object({
  uncovered_requirement_ids: z.array(z.string()),
  passes: z.number().int().nonnegative(),
});

export const RoleArchetypeSchema = z.enum([
  "swe",
  "fde-solutions",
  "ml-ai",
  "product-eng",
  "general",
]);

export const PlaybookSchema = z.object({
  role_archetype: RoleArchetypeSchema,
  interview_rounds: z.array(
    z.object({
      round: z.string().min(1),
      format: z.string().min(1),
      duration_minutes: z.number().int().positive(),
      focus: z.string().min(1),
      inferred: z.boolean(),
    })
  ),
  questions_to_ask: z.array(
    z.object({
      question: z.string().min(1),
      why_it_lands: z.string().min(1),
      target: z.enum(["recruiter", "hiring-manager", "engineer"]),
    })
  ),
  study_resources: z.array(
    z.object({
      topic: z.string().min(1),
      requirement_ids: z.array(z.string().min(1)),
      action: z.string().min(1),
      resource_query: z.string().min(1),
      official_docs_url: z.string().optional(),
    })
  ),
});

export const KitSchema = z.object({
  source: SourceSchema,
  company_brief: CompanyBriefSchema,
  role: RoleSchema,
  questions: z.array(QuestionSchema),
  flashcards: z.array(FlashcardSchema),
  schedule: ScheduleSchema,
  coverage: CoverageSchema,
  playbook: PlaybookSchema.optional(),
});

export type DrillType = z.infer<typeof DrillTypeSchema>;
export type FlashcardType = z.infer<typeof FlashcardTypeSchema>;
export type RoleArchetype = z.infer<typeof RoleArchetypeSchema>;
export type Playbook = z.infer<typeof PlaybookSchema>;

export type RequirementKind = z.infer<typeof RequirementKindSchema>;
export type RequirementPriority = z.infer<typeof RequirementPrioritySchema>;
export type QuestionCategory = z.infer<typeof QuestionCategorySchema>;
export type Requirement = z.infer<typeof RequirementSchema>;
export type Question = z.infer<typeof QuestionSchema>;
export type Flashcard = z.infer<typeof FlashcardSchema>;
export type ScheduleDay = z.infer<typeof ScheduleDaySchema>;
export type Schedule = z.infer<typeof ScheduleSchema>;
export type Coverage = z.infer<typeof CoverageSchema>;
export type Kit = z.infer<typeof KitSchema>;

export const BatchCaseInputSchema = z.object({
  id: z.string().min(1),
  jd: z.string(),
  company_url: z.string(),
  days: z.number().int().positive(),
});

export const BatchInputArraySchema = z.array(BatchCaseInputSchema);

export const BatchCaseOutputSchema = z.union([
  z.object({
    id: z.string().min(1),
    status: z.literal("ok"),
    kit: KitSchema,
    error: z.null(),
  }),
  z.object({
    id: z.string().min(1),
    status: z.literal("failed"),
    kit: z.null(),
    error: z.object({
      code: z.string(),
      message: z.string(),
    }),
  }),
]);

export const BatchOutputSchema = z.object({
  version: z.literal("1.0"),
  generated_at: z.string(),
  kits: z.array(BatchCaseOutputSchema),
});

export type BatchCaseInput = z.infer<typeof BatchCaseInputSchema>;
export type BatchCaseOutput = z.infer<typeof BatchCaseOutputSchema>;
export type BatchOutput = z.infer<typeof BatchOutputSchema>;

export interface KitValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validates both the structural Zod schema (Appendix A) and referential integrity
 * across requirements, questions, flashcards, and schedule days.
 */
export function validateKitIntegrity(kit: unknown): KitValidationResult {
  const parsed = KitSchema.safeParse(kit);
  if (!parsed.success) {
    return {
      valid: false,
      errors: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
    };
  }

  const data = parsed.data;
  const errors: string[] = [];

  const reqIds = new Set<string>();
  for (const req of data.role.requirements) {
    if (reqIds.has(req.id)) {
      errors.push(`Duplicate requirement id: ${req.id}`);
    }
    reqIds.add(req.id);
  }

  const questionIds = new Set<string>();
  for (const q of data.questions) {
    if (questionIds.has(q.id)) {
      errors.push(`Duplicate question id: ${q.id}`);
    }
    questionIds.add(q.id);
    for (const rId of q.requirement_ids) {
      if (!reqIds.has(rId)) {
        errors.push(`Question ${q.id} references unknown requirement id: ${rId}`);
      }
    }
  }

  const flashcardIds = new Set<string>();
  for (const fc of data.flashcards) {
    if (flashcardIds.has(fc.id)) {
      errors.push(`Duplicate flashcard id: ${fc.id}`);
    }
    flashcardIds.add(fc.id);
    for (const rId of fc.requirement_ids) {
      if (!reqIds.has(rId)) {
        errors.push(`Flashcard ${fc.id} references unknown requirement id: ${rId}`);
      }
    }
  }

  if (data.schedule.days.length !== data.schedule.days_available) {
    errors.push(
      `Schedule days length (${data.schedule.days.length}) does not match days_available (${data.schedule.days_available})`
    );
  }

  for (let i = 0; i < data.schedule.days.length; i++) {
    const day = data.schedule.days[i];
    if (day.day !== i + 1) {
      errors.push(`Schedule day index mismatch: expected day ${i + 1}, got ${day.day}`);
    }
    if (!Number.isInteger(day.minutes)) {
      errors.push(`Schedule day ${day.day} minutes must be an integer`);
    }
    for (const qId of day.question_ids) {
      if (!questionIds.has(qId)) {
        errors.push(`Schedule day ${day.day} references unknown question id: ${qId}`);
      }
    }
  }

  if (data.playbook) {
    for (const res of data.playbook.study_resources) {
      for (const rId of res.requirement_ids) {
        if (!reqIds.has(rId)) {
          errors.push(`Study resource "${res.topic}" references unknown requirement id: ${rId}`);
        }
      }
    }
  }

  return { valid: errors.length === 0, errors };
}
