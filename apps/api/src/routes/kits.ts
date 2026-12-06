import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import {
  buildMockEvaluationPrompt,
  buildStoryFeedbackPrompt,
  computeSubmissionHash,
  generatePlaybookSection,
  LlmGateway,
  MockEvaluationOutputSchema,
  QuestionCategorySchema,
  regenerateCompanyBrief,
  regenerateQuestionCategory,
  StoryFeedbackOutputSchema,
  validateKitIntegrity,
} from "@trao/core";
import { loadApiEnv } from "../config/env.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { KitModel } from "../models/Kit.js";
import {
  applyBuilderMutations,
  getPreservedQuestionIds,
  mergeMetaAfterCategoryRegen,
  normalizeMeta,
  recordMockAttempt,
  updatePracticeProgress,
} from "../services/builderState.js";
import { enqueueKitGeneration, kitEventHub, type KitStreamEvent } from "../services/kitRunner.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1024 * 1024 },
});

const CreateKitSchema = z.object({
  jd: z.string().trim().min(5, "Job description must be at least 5 characters."),
  company_url: z.string().trim().url("Please enter a valid company website URL (https://...)."),
  days: z.coerce.number().int().min(1).max(60).default(5),
  forceNew: z.boolean().optional(),
});

const BatchBodySchema = z.object({
  items: z
    .array(
      z.object({
        jd: z.string().trim().min(5),
        company_url: z.string().trim().url(),
        days: z.coerce.number().int().min(1).max(60).default(5),
      })
    )
    .min(1)
    .max(20),
});

const PatchKitSchema = z.object({
  version: z.number().int().optional(),
  company_brief: z
    .object({
      summary: z.string().optional(),
      what_they_do: z.string().optional(),
      hiring_process: z.string().optional(),
      public_discussion: z.string().optional(),
      pinned: z.boolean().optional(),
    })
    .optional(),
  questions: z.array(z.any()).optional(),
  questionMetaOverrides: z
    .record(
      z.object({
        origin: z.enum(["generated", "user"]).optional(),
        edited: z.boolean().optional(),
        pinned: z.boolean().optional(),
      })
    )
    .optional(),
  flashcards: z.array(z.any()).optional(),
  flashcardMetaOverrides: z
    .record(
      z.object({
        origin: z.enum(["generated", "user"]).optional(),
        edited: z.boolean().optional(),
        pinned: z.boolean().optional(),
      })
    )
    .optional(),
  days_available: z.number().int().min(1).max(60).optional(),
  reallocate_schedule: z.boolean().optional(),
  storyBank: z
    .array(
      z.object({
        id: z.string().min(1),
        title: z.string().min(1),
        context: z.string(),
        situation: z.string(),
        task: z.string(),
        action: z.string(),
        result: z.string(),
        requirement_ids: z.array(z.string()),
        updatedAt: z.string(),
      })
    )
    .optional(),
  playbook: z.any().optional(),
});

const RegenerateSchema = z.object({
  section: z.enum(["company_brief", "schedule", "questions", "playbook"]),
  category: QuestionCategorySchema.optional(),
  forcePinnedBrief: z.boolean().optional(),
});

const MockEvaluateSchema = z.object({
  questionId: z.string().min(1),
  answer: z.string().trim().min(10, "Please write at least a brief answer (10+ characters).").max(8000),
  followUpQuestion: z.string().optional(),
  followUpAnswer: z.string().max(4000).optional(),
});

const StoryFeedbackSchema = z.object({
  title: z.string().trim().min(2),
  context: z.string().default(""),
  situation: z.string().trim().min(5),
  task: z.string().default(""),
  action: z.string().trim().min(5),
  result: z.string().default(""),
});

const PracticeSchema = z.object({
  flashcardId: z.string().min(1),
  confidence: z.union([z.literal(1), z.literal(2), z.literal(3)]),
});

function parseCsvRows(csvText: string): Array<{ jd: string; company_url: string; days: number }> {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const splitCsvLine = (line: string): string[] => {
    const out: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === "," && !inQuotes) {
        out.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    out.push(current.trim());
    return out;
  };

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const jdIdx = headers.indexOf("jd");
  const urlIdx = headers.indexOf("company_url");
  const daysIdx = headers.indexOf("days");
  if (jdIdx === -1 || urlIdx === -1) return [];

  const items: Array<{ jd: string; company_url: string; days: number }> = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const jd = cols[jdIdx] ?? "";
    const company_url = cols[urlIdx] ?? "";
    const days = daysIdx >= 0 ? Number(cols[daysIdx]) || 5 : 5;
    if (jd && company_url) {
      items.push({ jd, company_url, days: Math.max(1, Math.min(60, Math.floor(days))) });
    }
  }
  return items;
}

export function createKitsRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  // List user's kits
  router.get("/", async (req: AuthedRequest, res) => {
    const docs = await KitModel.find({ userId: req.user!.id })
      .sort({ updatedAt: -1 })
      .select("-input.jd")
      .lean();
    res.json({
      kits: docs.map((doc) => ({
        ...doc,
        meta: normalizeMeta(doc.meta, doc.kit),
      })),
    });
  });

  // Get single kit owned by current user
  router.get("/:id", async (req: AuthedRequest, res) => {
    const doc = await KitModel.findOne({ _id: req.params.id, userId: req.user!.id }).lean();
    if (!doc) {
      res.status(404).json({
        error: { code: "NOT_FOUND", message: "Prep kit not found." },
      });
      return;
    }
    res.json({
      kitDoc: {
        ...doc,
        meta: normalizeMeta(doc.meta, doc.kit),
      },
    });
  });

  // SSE stream for live generation progress
  router.get("/:id/stream", async (req: AuthedRequest, res) => {
    const doc = await KitModel.findOne({ _id: req.params.id, userId: req.user!.id }).lean();
    if (!doc) {
      res.status(404).json({ error: { code: "NOT_FOUND", message: "Prep kit not found." } });
      return;
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    let closed = false;
    let lastSignature = `${doc.status}:${doc.progress.stage}:${doc.progress.percent}:${doc.progress.message}`;

    const sendEvent = (payload: KitStreamEvent) => {
      if (closed) return;
      lastSignature = `${payload.status}:${payload.stage}:${payload.percent}:${payload.message}`;
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    sendEvent({
      kitId: String(doc._id),
      status: doc.status,
      stage: doc.progress.stage,
      percent: doc.progress.percent,
      message: doc.progress.message,
      warnings: doc.warnings,
      error: doc.error,
    });

    if (doc.status === "completed" || doc.status === "failed") {
      res.end();
      return;
    }

    const closeStream = () => {
      if (closed) return;
      closed = true;
      clearInterval(heartbeat);
      clearInterval(dbPoll);
      kitEventHub.off(channel, listener);
      if (!res.writableEnded) {
        res.end();
      }
    };

    const listener = (ev: KitStreamEvent) => {
      sendEvent(ev);
      if (ev.status === "completed" || ev.status === "failed") {
        closeStream();
      }
    };

    // Poll MongoDB so SSE works across separate serverless invocations as well as single-process runs
    const dbPoll = setInterval(() => {
      if (closed) return;
      void KitModel.findOne({ _id: req.params.id, userId: req.user!.id })
        .select("status progress warnings error")
        .lean()
        .then((latest) => {
          if (closed || !latest) return;
          const sig = `${latest.status}:${latest.progress.stage}:${latest.progress.percent}:${latest.progress.message}`;
          if (sig !== lastSignature) {
            sendEvent({
              kitId: String(latest._id),
              status: latest.status,
              stage: latest.progress.stage,
              percent: latest.progress.percent,
              message: latest.progress.message,
              warnings: latest.warnings,
              error: latest.error,
            });
          }
          if (latest.status === "completed" || latest.status === "failed") {
            closeStream();
          }
        })
        .catch(() => undefined);
    }, 1500);

    const heartbeat = setInterval(() => {
      if (!closed) res.write(": heartbeat\n\n");
    }, 15_000);

    const channel = `kit:${String(doc._id)}`;
    kitEventHub.on(channel, listener);

    req.on("close", closeStream);
  });

  // Create single kit (with duplicate submission guard)
  router.post("/", async (req: AuthedRequest, res) => {
    const parsed = CreateKitSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Invalid kit request.",
        },
      });
      return;
    }

    const submissionHash = computeSubmissionHash(parsed.data.jd, parsed.data.company_url);

    // Handle duplicate submission gracefully: reuse in-flight or matching kit unless forceNew=true
    if (!parsed.data.forceNew) {
      const existing = await KitModel.findOne({
        userId: req.user!.id,
        submissionHash,
        "input.days": parsed.data.days,
        status: { $in: ["queued", "running", "completed"] },
      })
        .sort({ createdAt: -1 })
        .lean();

      if (existing) {
        res.status(200).json({
          kitId: String(existing._id),
          deduplicated: true,
          status: existing.status,
        });
        return;
      }
    }

    const created = await KitModel.create({
      userId: req.user!.id,
      status: "queued",
      input: {
        jd: parsed.data.jd,
        company_url: parsed.data.company_url,
        days: parsed.data.days,
      },
      submissionHash,
      progress: {
        stage: "queued",
        percent: 2,
        message: "Queued for research and generation...",
        history: [],
      },
    });

    const kitId = String(created._id);
    enqueueKitGeneration(kitId);

    res.status(202).json({
      kitId,
      deduplicated: false,
      status: "queued",
    });
  });

  // Create multiple kits via JSON body or uploaded JSON/CSV file
  router.post("/batch", upload.single("file"), async (req: AuthedRequest, res) => {
    let rawItems: unknown = req.body?.items;

    if (req.file) {
      const text = req.file.buffer.toString("utf8");
      const filename = req.file.originalname.toLowerCase();
      if (filename.endsWith(".csv")) {
        rawItems = parseCsvRows(text);
      } else {
        try {
          rawItems = JSON.parse(text);
        } catch {
          res.status(400).json({
            error: { code: "INVALID_FILE", message: "Uploaded JSON file could not be parsed." },
          });
          return;
        }
      }
    }

    const parsed = BatchBodySchema.safeParse({ items: rawItems });
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message:
            parsed.error.issues[0]?.message ??
            "Provide 1-20 valid items each with jd, company_url, and days.",
        },
      });
      return;
    }

    const createdIds: string[] = [];
    for (const item of parsed.data.items) {
      const submissionHash = computeSubmissionHash(item.jd, item.company_url);
      const created = await KitModel.create({
        userId: req.user!.id,
        status: "queued",
        input: item,
        submissionHash,
        progress: {
          stage: "queued",
          percent: 2,
          message: "Queued in batch...",
          history: [],
        },
      });
      const id = String(created._id);
      createdIds.push(id);
      enqueueKitGeneration(id);
    }

    res.status(202).json({ kitIds: createdIds });
  });

  // Builder mutation endpoint (edits, reordering, category moves, pins, schedule days)
  router.patch("/:id", async (req: AuthedRequest, res) => {
    const parsed = PatchKitSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Invalid patch payload.",
        },
      });
      return;
    }

    const doc = await KitModel.findOne({ _id: req.params.id, userId: req.user!.id });
    if (!doc || !doc.kit) {
      res.status(404).json({
        error: { code: "NOT_FOUND", message: "Completed prep kit not found." },
      });
      return;
    }

    const { kit: nextKit, meta: nextMeta } = applyBuilderMutations(
      doc.kit,
      doc.meta,
      parsed.data
    );

    const validation = validateKitIntegrity(nextKit);
    if (!validation.valid) {
      res.status(400).json({
        error: {
          code: "KIT_INTEGRITY_ERROR",
          message: validation.errors.join("; "),
        },
      });
      return;
    }

    doc.kit = nextKit;
    doc.meta = nextMeta;
    doc.version = (doc.version ?? 1) + 1;
    doc.markModified("kit");
    doc.markModified("meta");
    await doc.save();

    res.json({ kitDoc: doc });
  });

  // Section-scoped regeneration preserving user/edited/pinned items
  router.post("/:id/regenerate", async (req: AuthedRequest, res) => {
    const parsed = RegenerateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: { code: "VALIDATION_ERROR", message: "Invalid regenerate request." },
      });
      return;
    }

    const doc = await KitModel.findOne({ _id: req.params.id, userId: req.user!.id });
    if (!doc || !doc.kit) {
      res.status(404).json({
        error: { code: "NOT_FOUND", message: "Completed prep kit not found." },
      });
      return;
    }

    const env = loadApiEnv();
    const llm = new LlmGateway();
    const { section, category, forcePinnedBrief } = parsed.data;

    try {
      if (section === "company_brief") {
        if (doc.meta?.companyBrief?.pinned && !forcePinnedBrief) {
          res.status(409).json({
            error: {
              code: "BRIEF_PINNED",
              message: "Company brief is pinned. Unpin it first or confirm overwrite.",
            },
          });
          return;
        }

        const updatedKit = await regenerateCompanyBrief({
          kit: doc.kit,
          allowPrivateHosts: env.allowLocalFetch,
          llm,
        });

        doc.kit = updatedKit;
        if (doc.meta) {
          doc.meta.companyBrief = {
            origin: "generated",
            edited: false,
            pinned: false,
            updatedAt: new Date().toISOString(),
          };
        }
      } else if (section === "questions") {
        if (!category) {
          res.status(400).json({
            error: {
              code: "VALIDATION_ERROR",
              message: "Category is required when regenerating questions.",
            },
          });
          return;
        }

        const preservedIds = getPreservedQuestionIds(doc.kit, doc.meta, category);
        const { kit: updatedKit, addedQuestionIds, removedQuestionIds } =
          await regenerateQuestionCategory({
            kit: doc.kit,
            category,
            preservedQuestionIds: preservedIds,
            llm,
          });

        const validation = validateKitIntegrity(updatedKit);
        if (!validation.valid) {
          throw new Error(`KIT_INTEGRITY_ERROR: ${validation.errors.join("; ")}`);
        }

        doc.kit = updatedKit;
        doc.meta = mergeMetaAfterCategoryRegen(
          doc.meta,
          updatedKit,
          addedQuestionIds,
          removedQuestionIds
        );
      } else if (section === "schedule") {
        const { kit: updatedKit, meta: updatedMeta } = applyBuilderMutations(
          doc.kit,
          doc.meta,
          { reallocate_schedule: true }
        );
        doc.kit = updatedKit;
        doc.meta = updatedMeta;
      } else if (section === "playbook") {
        const playbook = await generatePlaybookSection({ kit: doc.kit, llm });
        doc.kit = { ...doc.kit, playbook };
        const validation = validateKitIntegrity(doc.kit);
        if (!validation.valid) {
          throw new Error(`KIT_INTEGRITY_ERROR: ${validation.errors.join("; ")}`);
        }
      }

      doc.version = (doc.version ?? 1) + 1;
      doc.markModified("kit");
      doc.markModified("meta");
      await doc.save();

      res.json({ kitDoc: doc });
    } catch (err) {
      res.status(502).json({
        error: {
          code: "REGENERATION_FAILED",
          message: err instanceof Error ? err.message : String(err),
        },
      });
    }
  });

  // Record flashcard practice confidence
  router.post("/:id/practice", async (req: AuthedRequest, res) => {
    const parsed = PracticeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: { code: "VALIDATION_ERROR", message: "Invalid practice payload." },
      });
      return;
    }

    const doc = await KitModel.findOne({ _id: req.params.id, userId: req.user!.id });
    if (!doc || !doc.kit) {
      res.status(404).json({
        error: { code: "NOT_FOUND", message: "Prep kit not found." },
      });
      return;
    }

    const exists = doc.kit.flashcards.some((f) => f.id === parsed.data.flashcardId);
    if (!exists) {
      res.status(404).json({
        error: { code: "NOT_FOUND", message: "Flashcard not found in this kit." },
      });
      return;
    }

    doc.meta = updatePracticeProgress(
      doc.meta,
      doc.kit,
      parsed.data.flashcardId,
      parsed.data.confidence
    );
    doc.markModified("meta");
    await doc.save();

    res.json({ practice: doc.meta.practice });
  });

  // Evaluate a written mock interview answer against the question rubric
  router.post("/:id/mock-evaluate", async (req: AuthedRequest, res) => {
    const parsed = MockEvaluateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Invalid mock answer payload.",
        },
      });
      return;
    }

    const doc = await KitModel.findOne({ _id: req.params.id, userId: req.user!.id });
    if (!doc || !doc.kit) {
      res.status(404).json({
        error: { code: "NOT_FOUND", message: "Prep kit not found." },
      });
      return;
    }

    const question = doc.kit.questions.find((q) => q.id === parsed.data.questionId);
    if (!question) {
      res.status(404).json({
        error: { code: "NOT_FOUND", message: "Question not found in this kit." },
      });
      return;
    }

    try {
      const llm = new LlmGateway();
      const { data: evaluation } = await llm.generateJson(
        buildMockEvaluationPrompt({
          roleTitle: doc.kit.role.title,
          companyName: doc.kit.source.company,
          companySummary: doc.kit.company_brief.summary,
          question,
          candidateAnswer: parsed.data.answer,
          followUpQuestion: parsed.data.followUpQuestion,
          followUpAnswer: parsed.data.followUpAnswer,
        }),
        MockEvaluationOutputSchema
      );

      const { meta: updatedMeta, entry } = recordMockAttempt(
        doc.meta,
        doc.kit,
        question.id,
        {
          answer: parsed.data.answer,
          followUpPrompt: parsed.data.followUpQuestion,
          followUpAnswer: parsed.data.followUpAnswer,
          score: evaluation.score,
          verdict: evaluation.verdict,
          strengths: evaluation.strengths,
          gaps: evaluation.gaps,
          nextFollowUp: evaluation.nextFollowUp,
          modelTip: evaluation.modelTip,
        }
      );

      doc.meta = updatedMeta;
      doc.markModified("meta");
      await doc.save();

      res.json({
        entry,
        mockAttempts: doc.meta.mockAttempts ?? {},
      });
    } catch (err) {
      res.status(502).json({
        error: {
          code: "MOCK_EVALUATION_FAILED",
          message: err instanceof Error ? err.message : String(err),
        },
      });
    }
  });

  // Critique a STAR story and suggest matching requirement IDs
  router.post("/:id/stories/feedback", async (req: AuthedRequest, res) => {
    const parsed = StoryFeedbackSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Provide Situation and Action details.",
        },
      });
      return;
    }

    const doc = await KitModel.findOne({ _id: req.params.id, userId: req.user!.id }).lean();
    if (!doc || !doc.kit) {
      res.status(404).json({
        error: { code: "NOT_FOUND", message: "Prep kit not found." },
      });
      return;
    }

    try {
      const llm = new LlmGateway();
      const { data: feedback } = await llm.generateJson(
        buildStoryFeedbackPrompt({
          roleTitle: doc.kit.role.title,
          requirements: doc.kit.role.requirements,
          story: parsed.data,
        }),
        StoryFeedbackOutputSchema
      );
      const validReqIds = new Set(doc.kit.role.requirements.map((r) => r.id));
      res.json({
        feedback: {
          ...feedback,
          suggested_requirement_ids: feedback.suggested_requirement_ids.filter((rId) =>
            validReqIds.has(rId)
          ),
        },
      });
    } catch (err) {
      res.status(502).json({
        error: {
          code: "STORY_FEEDBACK_FAILED",
          message: err instanceof Error ? err.message : String(err),
        },
      });
    }
  });

  // Delete kit
  router.delete("/:id", async (req: AuthedRequest, res) => {
    const deleted = await KitModel.findOneAndDelete({
      _id: req.params.id,
      userId: req.user!.id,
    }).lean();
    if (!deleted) {
      res.status(404).json({ error: { code: "NOT_FOUND", message: "Prep kit not found." } });
      return;
    }
    res.json({ ok: true });
  });

  return router;
}
