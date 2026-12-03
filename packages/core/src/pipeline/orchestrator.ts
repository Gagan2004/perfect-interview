import { createHash } from "node:crypto";
import { crawlCompanySite, type CrawlResult } from "../crawler/siteCrawler.js";
import { LlmGateway } from "../llm/gateway.js";
import {
  searchPublicDiscussions,
  type PublicDiscussionResult,
} from "../research/publicDiscussion.js";
import {
  type Flashcard,
  type Kit,
  type Playbook,
  type Question,
  type QuestionCategory,
  type Requirement,
  type RoleArchetype,
  validateKitIntegrity,
} from "../schemas/kit.js";
import { analyzeCoverage } from "./coverage.js";
import {
  buildCategoryQuestionsPrompt,
  buildCompanyBriefPrompt,
  buildCoverageGapPrompt,
  buildFlashcardsPrompt,
  buildJdExtractionPrompt,
  buildPlaybookPrompt,
  ExtractedRoleSchema,
  GeneratedFlashcardsSchema,
  GeneratedPlaybookSchema,
  GeneratedQuestionBatchSchema,
  SynthesizedBriefSchema,
} from "./prompts.js";
import { allocateSchedule } from "./schedule.js";

export type PipelineStage =
  | "validating"
  | "extracting_jd"
  | "crawling_site"
  | "searching_discussions"
  | "synthesizing_brief"
  | "generating_questions"
  | "checking_coverage"
  | "generating_flashcards"
  | "allocating_schedule"
  | "validating_kit"
  | "completed";

export interface ProgressEvent {
  stage: PipelineStage;
  percent: number;
  message: string;
}

export interface GenerateKitInput {
  jd: string;
  company_url: string;
  days: number;
}

export interface GenerateKitOptions {
  llm?: LlmGateway;
  allowPrivateHosts?: boolean;
  cachedCrawl?: CrawlResult;
  cachedDiscussion?: PublicDiscussionResult;
  onProgress?: (event: ProgressEvent) => void;
  maxCoveragePasses?: number;
}

export interface GenerateKitOutput {
  kit: Kit;
  warnings: string[];
  crawlResult: CrawlResult;
  discussionResult: PublicDiscussionResult;
}

export function computeSubmissionHash(jd: string, companyUrl: string): string {
  const normJd = jd.trim().replace(/\s+/g, " ").toLowerCase();
  const normUrl = companyUrl.trim().replace(/\/+$/, "").toLowerCase();
  return createHash("sha256").update(`${normUrl}::${normJd}`).digest("hex");
}

function normalizeRequirements(rawReqs: Requirement[]): Requirement[] {
  return rawReqs.map((r, idx) => ({
    ...r,
    id: `r${idx + 1}`,
    text: r.text.trim(),
  }));
}

function filterValidReqIds(ids: string[], validSet: Set<string>, fallbackId: string): string[] {
  const valid = [...new Set(ids.filter((id) => validSet.has(id)))];
  if (valid.length > 0) return valid;
  return fallbackId ? [fallbackId] : [];
}

function selectCategoryBuckets(
  requirements: Requirement[],
  seniority: string,
  hiringProcess: string,
  thinJd: boolean
): Array<{ category: QuestionCategory; reqs: Requirement[] }> {
  const mustReqs = requirements.filter((r) => r.priority === "must");
  const techReqs = requirements.filter((r) => r.kind === "technical" || r.kind === "domain");
  const behavReqs = requirements.filter((r) => r.kind === "behavioural");

  const buckets: Array<{ category: QuestionCategory; reqs: Requirement[] }> = [];

  if (techReqs.length > 0) {
    buckets.push({ category: "technical", reqs: techReqs });
  } else if (requirements.length > 0) {
    buckets.push({ category: "technical", reqs: requirements.slice(0, 3) });
  }

  if (behavReqs.length > 0) {
    buckets.push({ category: "behavioural", reqs: behavReqs });
  } else if (!thinJd && requirements.length > 0) {
    buckets.push({ category: "behavioural", reqs: mustReqs.length > 0 ? mustReqs.slice(0, 3) : requirements.slice(0, 2) });
  }

  const seniorSignal = /senior|staff|principal|lead|architect|manager/i.test(seniority);
  const designSignal = /system design|architecture|scale|distributed/i.test(
    `${hiringProcess} ${requirements.map((r) => r.text).join(" ")}`
  );

  if (!thinJd && (seniorSignal || designSignal || techReqs.length >= 3)) {
    const designReqs = techReqs.length > 0 ? techReqs.slice(0, 4) : requirements.slice(0, 3);
    if (designReqs.length > 0) {
      buckets.push({ category: "system-design", reqs: designReqs });
    }
  }

  if (requirements.length > 0) {
    const fitReqs = behavReqs.length > 0 ? behavReqs : mustReqs.length > 0 ? mustReqs : requirements;
    buckets.push({ category: "company-fit", reqs: fitReqs.slice(0, 3) });
  }

  return buckets;
}

/**
 * Full multi-step research, generation, deterministic coverage loop, and
 * deterministic scheduling pipeline shared by both the web backend and batch CLI.
 */
export async function generateInterviewKit(
  input: GenerateKitInput,
  options: GenerateKitOptions = {}
): Promise<GenerateKitOutput> {
  const emit = options.onProgress ?? (() => undefined);
  const llm = options.llm ?? new LlmGateway();
  const maxPasses = Math.max(2, options.maxCoveragePasses ?? 3);

  const jdText = input.jd?.trim() ?? "";
  if (jdText.length < 5) {
    throw new Error("EMPTY_JD: Job description is empty or too short to process.");
  }
  const daysAvailable = Math.max(1, Math.floor(input.days || 1));

  emit({
    stage: "extracting_jd",
    percent: 10,
    message: "Extracting role details and must/nice requirements from job description...",
  });

  const { data: extractedRole } = await llm.generateJson(
    buildJdExtractionPrompt(jdText, input.company_url),
    ExtractedRoleSchema
  );

  const normalizedReqs = normalizeRequirements(
    extractedRole.requirements.length > 0
      ? extractedRole.requirements
      : [
          {
            id: "r1",
            text: `Core competencies for ${extractedRole.role || "the stated role"}`,
            kind: "technical",
            priority: "must",
          },
        ]
  );
  const validReqIds = new Set(normalizedReqs.map((r) => r.id));
  const fallbackReqId = normalizedReqs[0].id;

  emit({
    stage: "crawling_site",
    percent: 25,
    message: `Crawling ${input.company_url} and ranking hiring & product pages...`,
  });

  const crawlResult =
    options.cachedCrawl ??
    (await crawlCompanySite(input.company_url, {
      allowPrivateHosts: options.allowPrivateHosts ?? false,
      maxPages: 6,
    }));

  const warnings: string[] = [...crawlResult.warnings];
  if (extractedRole.thin_jd) {
    warnings.push("Job description is brief/thin; kit avoids inventing unstated requirements.");
  }

  emit({
    stage: "searching_discussions",
    percent: 38,
    message: "Searching public interview discussions...",
  });

  const companyCandidate = extractedRole.company || inferCompanyFromUrl(input.company_url);
  const discussionResult =
    options.cachedDiscussion ??
    (await searchPublicDiscussions(companyCandidate, input.company_url));
  warnings.push(...discussionResult.warnings);

  emit({
    stage: "synthesizing_brief",
    percent: 50,
    message: "Synthesizing grounded company brief and hiring context...",
  });

  const { data: briefData } = await llm.generateJson(
    buildCompanyBriefPrompt(
      companyCandidate,
      input.company_url,
      crawlResult.pages,
      discussionResult.items,
      crawlResult.warnings
    ),
    SynthesizedBriefSchema
  );

  const verifiedCompanyName =
    extractedRole.company || briefData.company_name || inferCompanyFromUrl(input.company_url) || "Unknown Company";

  const resolvedLocation =
    extractedRole.location &&
    extractedRole.location.toLowerCase() !== "not specified"
      ? extractedRole.location
      : briefData.discovered_location?.trim() || "Not specified";

  const roleArchetype = inferRoleArchetype(extractedRole.role, jdText);

  const briefSources = [
    ...new Set([
      ...crawlResult.pagesUsed,
      ...discussionResult.items.map((i) => i.url).filter(Boolean),
    ]),
  ];

  // Step 5: Generate questions per category in separate calls
  const categoryBuckets = selectCategoryBuckets(
    normalizedReqs,
    extractedRole.seniority,
    briefData.hiring_process,
    extractedRole.thin_jd
  );

  const allQuestions: Question[] = [];
  let nextQIndex = 1;

  for (let i = 0; i < categoryBuckets.length; i++) {
    const bucket = categoryBuckets[i];
    const pct = 55 + Math.round(((i + 1) / Math.max(1, categoryBuckets.length)) * 18);
    emit({
      stage: "generating_questions",
      percent: pct,
      message: `Generating ${bucket.category} questions (${i + 1}/${categoryBuckets.length})...`,
    });

    const { data: qBatch } = await llm.generateJson(
      buildCategoryQuestionsPrompt({
        category: bucket.category,
        roleTitle: extractedRole.role || "Role",
        seniority: extractedRole.seniority || "Not specified",
        roleArchetype,
        requirements: bucket.reqs,
        companySummary: briefData.summary,
        whatTheyDo: briefData.what_they_do,
        hiringProcess: briefData.hiring_process,
        publicDiscussion: briefData.public_discussion,
        thinJd: extractedRole.thin_jd,
        existingPromptsToAvoid: allQuestions.map((q) => q.prompt),
      }),
      GeneratedQuestionBatchSchema
    );

    for (const q of qBatch.questions) {
      allQuestions.push({
        id: `q${nextQIndex++}`,
        requirement_ids: filterValidReqIds(q.requirement_ids, validReqIds, fallbackReqId),
        category: bucket.category,
        prompt: q.prompt.trim(),
        answer_outline: q.answer_outline.trim(),
        difficulty: q.difficulty,
        ...(q.drill_type ? { drill_type: q.drill_type } : {}),
        ...(q.code_snippet ? { code_snippet: q.code_snippet.trim() } : {}),
        ...(q.rubric && q.rubric.length > 0 ? { rubric: q.rubric } : {}),
        ...(q.follow_ups && q.follow_ups.length > 0 ? { follow_ups: q.follow_ups } : {}),
      });
    }
  }

  // Step 6: Deterministic Coverage Check + Multi-Pass Gap Closure
  let passes = 1;
  let coverageAnalysis = analyzeCoverage(normalizedReqs, allQuestions);

  while (passes < maxPasses) {
    const targetIds =
      coverageAnalysis.uncoveredMustIds.length > 0
        ? coverageAnalysis.uncoveredMustIds
        : passes === 1
        ? coverageAnalysis.uncoveredNiceIds
        : [];

    if (targetIds.length === 0) break;

    emit({
      stage: "checking_coverage",
      percent: 76 + passes * 3,
      message: `Coverage pass ${passes + 1}: closing ${targetIds.length} uncovered requirement(s)...`,
    });

    const uncoveredReqs = normalizedReqs.filter((r) => targetIds.includes(r.id));
    const { data: gapBatch } = await llm.generateJson(
      buildCoverageGapPrompt({
        roleTitle: extractedRole.role || "Role",
        seniority: extractedRole.seniority || "Not specified",
        uncoveredRequirements: uncoveredReqs,
        companySummary: briefData.summary,
        hiringProcess: briefData.hiring_process,
        existingQuestions: allQuestions,
      }),
      GeneratedQuestionBatchSchema
    );

    for (const q of gapBatch.questions) {
      allQuestions.push({
        id: `q${nextQIndex++}`,
        requirement_ids: filterValidReqIds(q.requirement_ids, validReqIds, uncoveredReqs[0].id),
        category: q.category,
        prompt: q.prompt.trim(),
        answer_outline: q.answer_outline.trim(),
        difficulty: q.difficulty,
        ...(q.drill_type ? { drill_type: q.drill_type } : {}),
        ...(q.code_snippet ? { code_snippet: q.code_snippet.trim() } : {}),
        ...(q.rubric && q.rubric.length > 0 ? { rubric: q.rubric } : {}),
        ...(q.follow_ups && q.follow_ups.length > 0 ? { follow_ups: q.follow_ups } : {}),
      });
    }

    passes++;
    coverageAnalysis = analyzeCoverage(normalizedReqs, allQuestions);
  }

  // Final deterministic guard: if any must-have was still missed by LLM tagging,
  // log an explicit warning (never silently fabricate coverage).
  if (coverageAnalysis.uncoveredMustIds.length > 0) {
    warnings.push(
      `Some must-have requirements remained uncovered after ${passes} passes: ${coverageAnalysis.uncoveredMustIds.join(", ")}`
    );
  }

  // Step 7: Flashcards
  emit({
    stage: "generating_flashcards",
    percent: 88,
    message: "Generating active-recall flashcards...",
  });

  const { data: fcBatch } = await llm.generateJson(
    buildFlashcardsPrompt({
      roleTitle: extractedRole.role || "Role",
      companyName: verifiedCompanyName,
      requirements: normalizedReqs,
      questions: allQuestions,
      companySummary: briefData.summary,
      whatTheyDo: briefData.what_they_do,
    }),
    GeneratedFlashcardsSchema
  );

  const flashcards: Flashcard[] = fcBatch.flashcards.map((fc, idx) => ({
    id: `f${idx + 1}`,
    front: fc.front.trim(),
    back: fc.back.trim(),
    requirement_ids: filterValidReqIds(fc.requirement_ids, validReqIds, fallbackReqId),
    ...(fc.card_type ? { card_type: fc.card_type } : {}),
  }));

  // Step 7b: Role Playbook & Study Resources (non-fatal enrichment)
  let playbook: Playbook | undefined;
  try {
    emit({
      stage: "generating_flashcards",
      percent: 91,
      message: "Building interview playbook, rounds, and study resources...",
    });
    const { data: pb } = await llm.generateJson(
      buildPlaybookPrompt({
        roleTitle: extractedRole.role || "Role",
        seniority: extractedRole.seniority || "Not specified",
        roleArchetype,
        companyName: verifiedCompanyName,
        companySummary: briefData.summary,
        whatTheyDo: briefData.what_they_do,
        hiringProcess: briefData.hiring_process,
        sources: briefSources,
        requirements: normalizedReqs,
      }),
      GeneratedPlaybookSchema
    );
    playbook = {
      ...pb,
      study_resources: pb.study_resources.map((sr) => ({
        ...sr,
        requirement_ids: filterValidReqIds(sr.requirement_ids, validReqIds, fallbackReqId),
      })),
    };
  } catch {
    warnings.push("Role playbook generation skipped due to provider response variance.");
  }

  // Step 8: Deterministic Schedule Allocation
  emit({
    stage: "allocating_schedule",
    percent: 94,
    message: `Allocating deterministic ${daysAvailable}-day study schedule...`,
  });

  const schedule = allocateSchedule(allQuestions, normalizedReqs, daysAvailable);

  const kit: Kit = {
    source: {
      company: verifiedCompanyName,
      company_url: input.company_url,
      role: extractedRole.role || "Not specified",
      location: resolvedLocation,
      jd_chars: input.jd.length,
      researched_at: new Date().toISOString(),
      pages_used: crawlResult.pagesUsed,
      research_warnings: warnings.length > 0 ? warnings : undefined,
      thin_jd: extractedRole.thin_jd,
    },
    company_brief: {
      summary: briefData.summary.trim(),
      what_they_do: briefData.what_they_do.trim(),
      sources: briefSources,
      hiring_process: briefData.hiring_process.trim(),
      public_discussion: briefData.public_discussion.trim(),
    },
    role: {
      title: extractedRole.role || "Not specified",
      seniority: extractedRole.seniority || "Not specified",
      responsibilities: extractedRole.responsibilities,
      requirements: normalizedReqs,
    },
    questions: allQuestions,
    flashcards,
    schedule,
    coverage: {
      uncovered_requirement_ids: coverageAnalysis.uncoveredRequirementIds,
      passes,
    },
    ...(playbook ? { playbook } : {}),
  };

  emit({
    stage: "validating_kit",
    percent: 98,
    message: "Validating kit schema and referential integrity...",
  });

  const validation = validateKitIntegrity(kit);
  if (!validation.valid) {
    throw new Error(`KIT_VALIDATION_FAILED: ${validation.errors.join("; ")}`);
  }

  emit({
    stage: "completed",
    percent: 100,
    message: "Interview prep kit ready.",
  });

  return {
    kit,
    warnings,
    crawlResult,
    discussionResult,
  };
}

export interface RegenerateCategoryParams {
  kit: Kit;
  category: QuestionCategory;
  preservedQuestionIds: Set<string>;
  llm?: LlmGateway;
}

/**
 * Regenerates a single question category while preserving all questions in other
 * categories and all user-created, edited, or pinned questions inside the target
 * category. Recomputes coverage deterministically and updates schedule references.
 */
export async function regenerateQuestionCategory(
  params: RegenerateCategoryParams
): Promise<{ kit: Kit; addedQuestionIds: string[]; removedQuestionIds: string[] }> {
  const { kit, category, preservedQuestionIds } = params;
  const llm = params.llm ?? new LlmGateway();

  const keptFromOtherCategories = kit.questions.filter((q) => q.category !== category);
  const keptInTargetCategory = kit.questions.filter(
    (q) => q.category === category && preservedQuestionIds.has(q.id)
  );
  const removedQuestionIds = kit.questions
    .filter((q) => q.category === category && !preservedQuestionIds.has(q.id))
    .map((q) => q.id);

  const allReqs = kit.role.requirements;
  const validReqIds = new Set(allReqs.map((r) => r.id));
  const fallbackReqId = allReqs[0]?.id ?? "r1";

  const targetReqs = selectRequirementsForCategory(allReqs, category);

  const roleArchetype =
    kit.playbook?.role_archetype ??
    inferRoleArchetype(
      kit.role.title,
      `${kit.role.responsibilities.join(" ")} ${kit.company_brief.summary}`
    );

  const { data: qBatch } = await llm.generateJson(
    buildCategoryQuestionsPrompt({
      category,
      roleTitle: kit.role.title,
      seniority: kit.role.seniority,
      roleArchetype,
      requirements: targetReqs,
      companySummary: kit.company_brief.summary,
      whatTheyDo: kit.company_brief.what_they_do,
      hiringProcess: kit.company_brief.hiring_process ?? "",
      publicDiscussion: kit.company_brief.public_discussion ?? "",
      thinJd: Boolean(kit.source.thin_jd),
      existingPromptsToAvoid: [
        ...keptFromOtherCategories.map((q) => q.prompt),
        ...keptInTargetCategory.map((q) => q.prompt),
      ],
    }),
    GeneratedQuestionBatchSchema
  );

  let maxNum = kit.questions.reduce((max, q) => {
    const match = q.id.match(/^q(\d+)$/);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);

  const newQuestions: Question[] = qBatch.questions.map((q) => ({
    id: `q${++maxNum}`,
    requirement_ids: filterValidReqIds(q.requirement_ids, validReqIds, fallbackReqId),
    category,
    prompt: q.prompt.trim(),
    answer_outline: q.answer_outline.trim(),
    difficulty: q.difficulty,
    ...(q.drill_type ? { drill_type: q.drill_type } : {}),
    ...(q.code_snippet ? { code_snippet: q.code_snippet.trim() } : {}),
    ...(q.rubric && q.rubric.length > 0 ? { rubric: q.rubric } : {}),
    ...(q.follow_ups && q.follow_ups.length > 0 ? { follow_ups: q.follow_ups } : {}),
  }));

  const mergedQuestions = [
    ...keptFromOtherCategories,
    ...keptInTargetCategory,
    ...newQuestions,
  ];

  const coverageAnalysis = analyzeCoverage(allReqs, mergedQuestions);
  const updatedSchedule = allocateSchedule(
    mergedQuestions,
    allReqs,
    kit.schedule.days_available
  );

  const updatedKit: Kit = {
    ...kit,
    questions: mergedQuestions,
    schedule: updatedSchedule,
    coverage: {
      uncovered_requirement_ids: coverageAnalysis.uncoveredRequirementIds,
      passes: kit.coverage.passes,
    },
  };

  return {
    kit: updatedKit,
    addedQuestionIds: newQuestions.map((q) => q.id),
    removedQuestionIds,
  };
}

/**
 * Regenerates the company_brief section only, leaving role, questions,
 * flashcards, and schedule untouched.
 */
export async function regenerateCompanyBrief(params: {
  kit: Kit;
  allowPrivateHosts?: boolean;
  llm?: LlmGateway;
}): Promise<Kit> {
  const { kit } = params;
  const llm = params.llm ?? new LlmGateway();

  const crawlResult = await crawlCompanySite(kit.source.company_url, {
    allowPrivateHosts: params.allowPrivateHosts ?? false,
    maxPages: 6,
  });
  const discussionResult = await searchPublicDiscussions(
    kit.source.company,
    kit.source.company_url
  );

  const { data: briefData } = await llm.generateJson(
    buildCompanyBriefPrompt(
      kit.source.company,
      kit.source.company_url,
      crawlResult.pages,
      discussionResult.items,
      crawlResult.warnings
    ),
    SynthesizedBriefSchema
  );

  const briefSources = [
    ...new Set([
      ...crawlResult.pagesUsed,
      ...discussionResult.items.map((i) => i.url).filter(Boolean),
    ]),
  ];

  return {
    ...kit,
    source: {
      ...kit.source,
      researched_at: new Date().toISOString(),
      pages_used: crawlResult.pagesUsed,
      research_warnings:
        crawlResult.warnings.length > 0 ? crawlResult.warnings : undefined,
    },
    company_brief: {
      summary: briefData.summary.trim(),
      what_they_do: briefData.what_they_do.trim(),
      sources: briefSources,
      hiring_process: briefData.hiring_process.trim(),
      public_discussion: briefData.public_discussion.trim(),
    },
  };
}

function inferRoleArchetype(roleTitle: string, jdText: string): RoleArchetype {
  const combined = `${roleTitle}\n${jdText.slice(0, 1200)}`.toLowerCase();
  if (/\b(forward deployed|fde|solutions engineer|customer engineer|deployment engineer)\b/.test(combined)) {
    return "fde-solutions";
  }
  if (/\b(ml engineer|machine learning|ai engineer|llm engineer|applied scientist)\b/.test(combined)) {
    return "ml-ai";
  }
  if (/\b(product engineer)\b/.test(combined)) {
    return "product-eng";
  }
  if (/\b(software engineer|backend|frontend|full-?stack|developer|swe|sde)\b/.test(combined)) {
    return "swe";
  }
  return "general";
}

/**
 * Generates or refreshes the role Playbook section on an existing kit without
 * modifying questions, flashcards, or user edits.
 */
export async function generatePlaybookSection(params: {
  kit: Kit;
  llm?: LlmGateway;
}): Promise<Playbook> {
  const { kit } = params;
  const llm = params.llm ?? new LlmGateway();
  const validReqIds = new Set(kit.role.requirements.map((r) => r.id));
  const fallbackReqId = kit.role.requirements[0]?.id ?? "r1";
  const roleArchetype = inferRoleArchetype(
    kit.role.title,
    `${kit.role.responsibilities.join(" ")} ${kit.company_brief.summary}`
  );

  const { data: pb } = await llm.generateJson(
    buildPlaybookPrompt({
      roleTitle: kit.role.title,
      seniority: kit.role.seniority,
      roleArchetype,
      companyName: kit.source.company,
      companySummary: kit.company_brief.summary,
      whatTheyDo: kit.company_brief.what_they_do,
      hiringProcess: kit.company_brief.hiring_process ?? "",
      sources: kit.company_brief.sources,
      requirements: kit.role.requirements,
    }),
    GeneratedPlaybookSchema
  );

  return {
    ...pb,
    study_resources: pb.study_resources.map((sr) => ({
      ...sr,
      requirement_ids: filterValidReqIds(sr.requirement_ids, validReqIds, fallbackReqId),
    })),
  };
}

function selectRequirementsForCategory(
  requirements: Requirement[],
  category: QuestionCategory
): Requirement[] {
  if (category === "behavioural") {
    const behav = requirements.filter((r) => r.kind === "behavioural");
    return behav.length > 0 ? behav : requirements.slice(0, 4);
  }
  if (category === "technical" || category === "system-design") {
    const tech = requirements.filter((r) => r.kind === "technical" || r.kind === "domain");
    return tech.length > 0 ? tech : requirements.slice(0, 4);
  }
  const must = requirements.filter((r) => r.priority === "must");
  return must.length > 0 ? must.slice(0, 4) : requirements.slice(0, 4);
}

function inferCompanyFromUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, "");
    if (host === "localhost" || /^\d+\.\d+\.\d+\.\d+$/.test(host)) {
      const seg = parsed.pathname.split("/").filter(Boolean)[0];
      return seg ? seg.charAt(0).toUpperCase() + seg.slice(1) : "Local Test Company";
    }
    const base = host.split(".")[0] ?? "Company";
    return base.charAt(0).toUpperCase() + base.slice(1);
  } catch {
    return "Company";
  }
}
