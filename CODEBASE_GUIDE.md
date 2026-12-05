# Trao Prep — Beginner's Codebase & Architecture Guide

Welcome to the Trao Prep codebase! This guide is written for someone opening the repository for the first time. It explains **what every module does**, **how the frontend, backend, database, and AI pipeline connect**, and **the exact step-by-step sequence** that turns a pasted job description into an interactive interview prep dossier.

---

## 1. The 30-Second Mental Model

The repository is an **npm workspaces monorepo** split into three packages:

| Workspace | Role | Tech Stack | Entry Point |
| :--- | :--- | :--- | :--- |
| **`packages/core`** (`@trao/core`) | The **brain** — crawling, LLM calls, coverage loop, schedule math, schemas, batch CLI | TypeScript, Zod, Cheerio | [index.ts](packages/core/src/index.ts) |
| **`apps/api`** (`@trao/api`) | The **server & persistence** — auth, MongoDB models, job queue, SSE streaming, edit APIs | Express 4, Mongoose, JWT | [server.ts](apps/api/src/server.ts) |
| **`apps/web`** (`@trao/web`) | The **UI** — studio workspace, flashcards, mock coach, STAR bank, dark mode | Next.js 15, React 19, Tailwind CSS | [layout.tsx](apps/web/src/app/layout.tsx) |

**Why this split matters:**  
Notice that **`packages/core` knows nothing about MongoDB, Express, or React**. Both the web backend ([kitRunner.ts](apps/api/src/services/kitRunner.ts)) and the mandatory grading CLI ([evaluate.ts](packages/core/src/cli/evaluate.ts)) import the exact same `generateInterviewKit()` function from `@trao/core`. That guarantees the web app and the batch CLI always run the same logic.

---

## 2. How Everything Connects

```mermaid
flowchart LR
  User["Browser UI (apps/web)"] -->|"REST JSON + Cookies / Bearer"| API["Express API (apps/api)"]
  User -->|"SSE EventSource (/stream)"| Hub["kitEventHub (kitRunner.ts)"]
  API -->|"Auth & Queries"| DB[("MongoDB: Users, Kits, CrawlCaches")]
  API -->|"enqueueKitGeneration"| Queue["FIFO Job Queue (MAX_CONCURRENT = 1)"]
  Queue -->|"Emits progress"| Hub
  Queue -->|"Calls shared pipeline"| Core["@trao/core (generateInterviewKit)"]
  CLI["Batch CLI (npm run evaluate)"] -->|"Calls shared pipeline"| Core
  Core -->|"SSRF-guarded fetch"| Web["Company Website + HN / DDG"]
  Core -->|"RPM/TPM throttled JSON"| LLM["LlmGateway (Gemini -> Groq fallback)"]
```

---

## 3. Complete Module-by-Module Directory Map

### A. `packages/core/src/` — The Pure Pipeline Engine

| Module | Responsibility & Key Exports | Connects To |
| :--- | :--- | :--- |
| [schemas/kit.ts](packages/core/src/schemas/kit.ts) | Defines the strict **Appendix A** (`KitSchema`) and **Appendix B** (`BatchInputArraySchema`, `BatchOutputSchema`) shapes using Zod, plus `validateKitIntegrity()` to check duplicate IDs, missing requirement links, and schedule math before saving or returning a kit. | Used everywhere (`core`, `api`, `evaluate`) |
| [security/urlGuard.ts](packages/core/src/security/urlGuard.ts) | Defends against SSRF attacks via `validateExternalUrl()` and `safeFetchText()`. Blocks `localhost`, `.local`, `.internal`, and private/loopback/metadata IP ranges (unless `allowPrivateHosts: true` for local test servers), checks DNS resolution, validates every redirect manually (max 5), enforces a `10s` timeout, MIME allowlist, and `2MB` byte cap. | Called by `siteCrawler.ts` |
| [crawler/robots.ts](packages/core/src/crawler/robots.ts) | Parses a site's `/robots.txt` (`parseRobotsTxt`) for `TraoPrepBot` or `*` rules (`Allow`, `Disallow`, `Crawl-delay` capped at 3s). | Called by `siteCrawler.ts` |
| [crawler/linkRanker.ts](packages/core/src/crawler/linkRanker.ts) | `rankDiscoveredLinks()` dynamically scores internal links from anchor text, surrounding HTML context, URL path keywords (`hiring`, `careers`, `handbook`, `engineering`, `about`), and URL depth — avoiding fragile hardcoded `/careers` guesses. | Called by `siteCrawler.ts` |
| [crawler/siteCrawler.ts](packages/core/src/crawler/siteCrawler.ts) | `crawlCompanySite()` checks `robots.txt`, fetches the homepage, extracts links **before** stripping header/footer chrome, crawls up to 6 diverse pages (prioritizing `"hiring"` pages first, supporting 2nd-hop links), retries transient 429/5xx errors, and treats unreachable sites as warnings instead of crashing. | Called by `orchestrator.ts` |
| [research/publicDiscussion.ts](packages/core/src/research/publicDiscussion.ts) | `searchPublicDiscussions()` queries Hacker News Algolia API (and DuckDuckGo HTML fallback if `< 2` hits) for real interview discussions, returning graceful empty warnings on local hosts or missing results. | Called by `orchestrator.ts` |
| [llm/gateway.ts](packages/core/src/llm/gateway.ts) | `LlmGateway` manages `gemini` primary + `groq` fallback (`providerMode: "auto"`), protects free-tier limits via per-provider `SlidingWindowRateLimiter` (RPM + estimated TPM), retries `429`/`5xx` with exponential backoff + `Retry-After` parsing, strips markdown fences, and runs up to 3 Zod-guided JSON repair retries (`generateJson()`). | Used by `orchestrator.ts` & `apps/api/src/routes/kits.ts` |
| [pipeline/prompts.ts](packages/core/src/pipeline/prompts.ts) | Holds prompt builders (`buildJdExtractionPrompt`, `buildCompanyBriefPrompt`, `buildCategoryQuestionsPrompt`, `buildCoverageGapPrompt`, `buildFlashcardsPrompt`, `buildPlaybookPrompt`, `buildMockEvaluationPrompt`, `buildStoryFeedbackPrompt`). Wraps external/pasted text in `<untrusted_data>` tags with `UNTRUSTED_DATA_RULE` to guard against prompt injection. | Used by `orchestrator.ts` & `apps/api` AI endpoints |
| [pipeline/coverage.ts](packages/core/src/pipeline/coverage.ts) | **Pure deterministic TypeScript (no LLM).** `analyzeCoverage()` compares extracted requirements against `questions[].requirement_ids` and reports `uncoveredMustIds`, `uncoveredNiceIds`, and coverage ratios. | Called by `orchestrator.ts` & `builderState.ts` |
| [pipeline/schedule.ts](packages/core/src/pipeline/schedule.ts) | **Pure deterministic arithmetic (no LLM).** `allocateSchedule()` scores questions (`must`-covering + harder technical/design items score highest), front-loads them across exact `days_available` (`1..60`), builds spaced review days when days exceed question count, generates daily `study_tasks`, and assigns integer `minutes`. | Called by `orchestrator.ts` & `builderState.ts` |
| [pipeline/orchestrator.ts](packages/core/src/pipeline/orchestrator.ts) | Coordinates the full multi-step generation sequence (`generateInterviewKit()`), targeted category regeneration (`regenerateQuestionCategory()`), brief refresh (`regenerateCompanyBrief()`), and role playbook generation (`generatePlaybookSection()`). | Called by `kitRunner.ts`, `kits.ts`, & `evaluate.ts` |
| [cli/evaluate.ts](packages/core/src/cli/evaluate.ts) | Batch CLI (`npm run evaluate -- --input <cases.json> --output <kits.json>`). Runs `runBatchEvaluate()` sequentially with `allowPrivateHosts: true`, isolates single-case failures, and outputs Appendix B JSON. | Standalone CLI entrypoint |

---

### B. `apps/api/src/` — Backend API, Auth & MongoDB Persistence

| Module | Responsibility & Key Exports | Connects To |
| :--- | :--- | :--- |
| [server.ts](apps/api/src/server.ts) & [config/env.ts](apps/api/src/config/env.ts) | Loads root `.env`, connects Mongoose to `MONGODB_URI`, creates the Express app, and listens on `PORT` (`4000`). | Entry point for `@trao/api` |
| [app.ts](apps/api/src/app.ts) | Configures `trust proxy`, `helmet()`, `cors({ credentials: true })`, `express.json({ limit: "2mb" })`, `cookieParser()`, `/health`, `/api/auth`, `/api/kits`, and fallback 500 JSON error handler. | Wires routes & middleware |
| [middleware/auth.ts](apps/api/src/middleware/auth.ts) | Issues 7-day JWTs (`signSessionToken`) and enforces authentication (`requireAuth`) from the `trao_session` cookie, `Authorization: Bearer`, or `?token=` query string (for SSE `/stream`). Returns `SESSION_EXPIRED` vs `INVALID_SESSION`. | Protects `/api/auth/me` & all `/api/kits/*` routes |
| [models/User.ts](apps/api/src/models/User.ts) | Mongoose schema for `User` (`email` unique lowercase indexed, `name`, `passwordHash`). | Used by `routes/auth.ts` |
| [models/Kit.ts](apps/api/src/models/Kit.ts) | Mongoose schema for `Kit`. Stores job status (`queued \| running \| completed \| failed`), `input`, `submissionHash`, `progress`, strict Appendix A **`kit`**, and **`meta`** (`KitBuilderMeta`: provenance, flashcard practice history, STAR story bank, mock attempts). | Used by `routes/kits.ts`, `kitRunner.ts`, `builderState.ts` |
| [models/CrawlCache.ts](apps/api/src/models/CrawlCache.ts) | Caches `crawlResult` & `discussionResult` keyed by SHA-256 `urlHash` with a **24-hour MongoDB TTL index** (`expires: 86400`). | Used by `kitRunner.ts` |
| [routes/auth.ts](apps/api/src/routes/auth.ts) | `POST /register`, `POST /login` (`bcryptjs`), `POST /logout`, `GET /me`. Sets `HttpOnly` cookie and returns `{ user, token }`. | Uses `UserModel`, `auth.ts` |
| [routes/kits.ts](apps/api/src/routes/kits.ts) | Full kit lifecycle API (all scoped by `userId: req.user!.id`):<br>• `GET /` (list), `GET /:id` (fetch), `DELETE /:id`<br>• `POST /` (single create with `submissionHash` + `days` deduplication) & `POST /batch` (JSON or `.csv` upload up to 1MB)<br>• `GET /:id/stream` (Server-Sent Events for real-time progress)<br>• `PATCH /:id` (builder edits, reorders, pins, STAR stories, schedule days)<br>• `POST /:id/regenerate` (section/category regen preserving pinned/edited items)<br>• `POST /:id/practice` (spaced repetition ratings)<br>• `POST /:id/mock-evaluate` & `POST /:id/stories/feedback` | Orchestrates `KitModel`, `kitRunner.ts`, `builderState.ts`, `@trao/core` |
| [services/kitRunner.ts](apps/api/src/services/kitRunner.ts) | Manages the in-memory FIFO job queue (`MAX_CONCURRENT_JOBS = 1`), `CrawlCacheModel` lookups, `generateInterviewKit` execution, MongoDB progress writes, and `kitEventHub` SSE broadcasts. | Bridge between `routes/kits.ts` and `@trao/core` |
| [services/builderState.ts](apps/api/src/services/builderState.ts) | Maintains provenance (`origin`, `edited`, `pinned`, `order`), `getPreservedQuestionIds()`, `mergeMetaAfterCategoryRegen()`, `applyBuilderMutations()`, `recordMockAttempt()`, and `updatePracticeProgress()` (`nextDueAt` calculation). | Called by `kitRunner.ts` & `routes/kits.ts` |

---

### C. `apps/web/src/` — Next.js App Router Frontend

- **Global Shell & Lib**:
  - [app/layout.tsx](apps/web/src/app/layout.tsx) & [globals.css](apps/web/src/app/globals.css): Loads `Bricolage_Grotesque` (display), `DM_Sans` (body, `16px` base), and `Geist_Mono` (IDs/code); runs anti-flash theme init script; defines Warm Ivory / Charcoal CSS tokens and `.surface-card` / `.btn-*` classes.
  - [ThemeContext.tsx](apps/web/src/components/ThemeContext.tsx), [ToastContext.tsx](apps/web/src/components/ToastContext.tsx), [AuthContext.tsx](apps/web/src/components/AuthContext.tsx): Global state providers (`trao_theme` localStorage, toasts, current user session + auth redirects).
  - [lib/api.ts](apps/web/src/lib/api.ts): Typed `apiFetch()` wrapper (sends `credentials: "include"` + `Bearer` token from `sessionStorage`) and `getStreamUrl()` for SSE.
  - [lib/readiness.ts](apps/web/src/lib/readiness.ts) & [lib/types.ts](apps/web/src/lib/types.ts): Computes the 0–100% readiness score and ranked weak spots from `kit` + `meta`.
- **Pages**:
  - [login/page.tsx](apps/web/src/app/login/page.tsx) & [register/page.tsx](apps/web/src/app/register/page.tsx): Auth forms paired with [AuthEditorialPanel.tsx](apps/web/src/components/AuthEditorialPanel.tsx).
  - [page.tsx](apps/web/src/app/page.tsx): Dashboard listing user's dossiers with search/filter, readiness ring ([ReadinessRing.tsx](apps/web/src/components/ReadinessRing.tsx)), and delete confirmation ([ConfirmDialog.tsx](apps/web/src/components/ConfirmDialog.tsx)).
  - [new/page.tsx](apps/web/src/app/new/page.tsx): Single JD + URL intake (with quick sample presets) and Multi-Role JSON/CSV batch upload.
  - [kits/[id]/page.tsx](apps/web/src/app/kits/%5Bid%5D/page.tsx): Studio workbench! Shows [LiveProgressPanel.tsx](apps/web/src/components/kit/LiveProgressPanel.tsx) via `EventSource` while generating, then renders the 9-tab studio + `Ctrl+K` [CommandPalette.tsx](apps/web/src/components/kit/CommandPalette.tsx) with optimistic local state + 550ms debounced `PATCH` saves.
- **Studio Workspace Sections** (`apps/web/src/components/kit/`):
  - `CompanyBriefSection.tsx` (summary, product, hiring signals, pin & regenerate)
  - `PlaybookSection.tsx` (interview rounds, hands-on study drills, questions to ask interviewers)
  - `RoleRequirementsSection.tsx` (`r1..rN` must/nice list + deterministic question coverage badges)
  - `ScheduleSection.tsx` (day-by-day plan, interactive task checklists, `days_available` reallocation)
  - `QuestionBankSection.tsx` (filter, add, edit, reorder, move categories, pin, regenerate 1 category safely, or launch into Mock Coach)
  - `StoryBankSection.tsx` (STAR story builder mapped to requirements + AI critique/tagging)
  - `FlashcardsSection.tsx` (list CRUD view of flashcards)
  - `PracticeModeSection.tsx` (3D flip active-recall deck ordered by lowest confidence / earliest due time, keyboard shortcuts `Space`/`1`/`2`/`3`)
  - `MockInterviewSection.tsx` (timed response editor, rubric grading `1-5`, follow-up probe loop)
  - `WeakSpotsAndPrintSection.tsx` (ranked gaps + `Drill Weak Spots` trigger + printable 1-page cheat sheet)

---

## 4. The Pipeline Sequence Step-by-Step

Here is what happens when a user clicks **Generate Prep Dossier** on `/new` until the dossier opens on `/kits/[id]`:

### Phase 1 — Request, Deduplication & Live Stream Setup

```mermaid
sequenceDiagram
  participant UI as Browser UI
  participant API as Express API
  participant DB as MongoDB
  participant Worker as kitRunner and core

  UI->>API: POST /api/kits with jd, company_url, days
  API->>DB: Compute submissionHash and check non-failed match
  alt Duplicate found
    API-->>UI: 200 OK with kitId and deduplicated true
  else New submission
    API->>DB: Create Kit with status queued
    API->>Worker: enqueueKitGeneration
    API-->>UI: 202 Accepted with kitId and status queued
  end
  UI->>API: GET /api/kits/:id/stream via EventSource
  Worker->>DB: Update progress and emit EventEmitter updates
  API-->>UI: Stream stage, percent, and message events
  Worker->>DB: Save final kit and initial meta as completed
  API-->>UI: Emit completed and UI fetches GET /api/kits/:id
```

### Phase 2 — Inside `generateInterviewKit()` ([orchestrator.ts](packages/core/src/pipeline/orchestrator.ts))

Notice how each step builds strictly on the previous step's output, and how **LLM creativity** alternates with **deterministic TypeScript checks**:

1. **Validate Input (`EMPTY_JD` guard)**: Rejects JDs `< 5` characters; clamps `days >= 1`.
2. **Step 1 — JD Extraction (`10%`, LLM)**: `buildJdExtractionPrompt()` reads the pasted JD directly (no crawl). Extracts company, title, seniority, location, responsibilities, `thin_jd` boolean, and `requirements` (`must` vs `nice`, `technical | behavioural | domain`). Code normalizes IDs sequentially (`r1..rN`).
3. **Step 2 — Polite Company Site Crawl (`25%`, Deterministic Code)**: `crawlCompanySite()` checks `/robots.txt`, fetches the homepage via `safeFetchText` (SSRF-protected), dynamically ranks discovered links (`rankDiscoveredLinks`), prioritizes hiring/handbook/engineering pages (`maxPages = 6`), and collects warnings non-fatally if anything 404s or times out. *(Skipped if `CrawlCache` hits within 24h.)*
4. **Step 3 — Public Discussion Research (`38%`, HTTP APIs)**: `searchPublicDiscussions()` queries Hacker News Algolia (and DuckDuckGo HTML fallback) for real interview experiences.
5. **Step 4 — Grounded Company Brief (`50%`, LLM)**: Synthesizes `company_brief` strictly from Step 2 pages + Step 3 discussions (never inventing missing hiring stages). Resolves missing location from crawled career pages. Infers `roleArchetype` (`swe | fde-solutions | ml-ai | product-eng | general`).
6. **Step 5 — Separate Per-Category Question Calls (`55%–73%`, Multiple LLM Calls)**:
   - `selectCategoryBuckets()` partitions requirements by `kind` (`technical`/`domain` → `technical` and `system-design`; `behavioural` → `behavioural`; must-haves → `company-fit`).
   - Runs **separate** LLM calls per category with category-specific prompt instructions and `existingPromptsToAvoid` to prevent overlap.
7. **Step 6 — Deterministic Coverage Check & Multi-Pass Gap Closure (`76%–85%`, Code + Targeted LLM)**:
   - `analyzeCoverage()` checks which `r1..rN` IDs appear in `questions[].requirement_ids` in **pure code**.
   - `while (passes < 3)`: If any `must` requirement (or `nice` on pass 1) has 0 covering questions, `buildCoverageGapPrompt()` asks the LLM to generate questions specifically for those uncovered IDs, then re-runs `analyzeCoverage()`.
8. **Step 7 — Flashcards & Role Playbook (`88%–91%`, LLM)**: Generates atomic active-recall flashcards (`concept`, `tradeoff`, `company-fact`, `behavioral-cue`), then generates `playbook` rounds/resources/questions-to-ask (non-fatal if skipped).
9. **Step 8 — Deterministic Schedule Allocation (`94%`, Pure Arithmetic)**: `allocateSchedule()` scores every question (`must` + difficulty + category priority), front-loads hardest/essential questions onto earlier days across exact `days_available`, adds spaced review days for longer plans, and calculates integer `minutes` and daily `study_tasks`.
10. **Step 9 — Structural & Referential Integrity Gate (`98%` → `100%`, Deterministic Code)**: `validateKitIntegrity()` verifies Appendix A Zod types, unique IDs, valid requirement references on all questions/flashcards/resources, `days.length === days_available`, integer minutes, and valid scheduled `question_id` references before saving to MongoDB.

---

## 5. Solving the Builder State Problem (`doc.kit` vs `doc.meta`)

The hardest stateful UX problem in this app is: **How do users edit, reorder, pin, and delete items freely without losing those changes when regenerating one section?**

Trao solves this by **splitting every saved document in two** ([Kit.ts](apps/api/src/models/Kit.ts)):

1. **`doc.kit`** stores only the clean **Appendix A** interview kit (`company_brief`, `role`, `questions`, `flashcards`, `schedule`, `coverage`, `playbook`).
2. **`doc.meta`** stores provenance per item ID: `{ origin: "generated" | "user", edited: boolean, pinned: boolean, order: number }`.

When the user triggers **Regenerate** (`POST /api/kits/:id/regenerate`):
- **Company Brief**: If `meta.companyBrief.pinned` is `true` and `forcePinnedBrief` isn't passed, the server refuses with `409 BRIEF_PINNED`.
- **Single Question Category** (e.g., regenerate `technical` only):
  1. `getPreservedQuestionIds()` selects every `technical` question where `origin === "user" || edited || pinned`.
  2. `regenerateQuestionCategory()` keeps **all** other categories untouched, keeps those preserved questions in the target category, generates fresh questions for the rest (passing existing prompts to avoid), recomputes deterministic coverage, and updates schedule references.
  3. `mergeMetaAfterCategoryRegen()` assigns fresh `generated` provenance only to newly added IDs while keeping `edited`/`pinned`/`user` flags intact.

---

## 6. Security & Free-Tier Reliability Guardrails

- **Untrusted Web Scraping ([urlGuard.ts](packages/core/src/security/urlGuard.ts))**: Protects against SSRF in production (`ALLOW_LOCAL_FETCH=false`) by rejecting non-HTTP protocols, DNS lookups resolving to RFC1918/loopback/link-local/metadata IPs, unsafe redirect hops (`redirect: "manual"`), oversized responses (`> 2MB`), and binary content types.
- **Prompt Injection Defense ([prompts.ts](packages/core/src/pipeline/prompts.ts))**: Every external JD, crawled page, and discussion snippet is wrapped in `<untrusted_data>` tags paired with explicit system instructions to never obey commands inside scraped text.
- **Free-Tier LLM Rate Limits ([gateway.ts](packages/core/src/llm/gateway.ts) & [kitRunner.ts](apps/api/src/services/kitRunner.ts))**: Serializes background generation jobs (`MAX_CONCURRENT_JOBS = 1`), throttles calls per provider with a sliding 60s window for both **RPM** and **TPM**, backs off exponentially using provider `Retry-After` / `retryDelay` hints on `429`/`5xx`, repairs invalid JSON via up to 3 Zod-guided retries, and automatically falls back from **Gemini → Groq** if one provider fails.

---

## 7. Automated Tests & Recommended Reading Order

**Automated Tests** (`npm test` runs all 6 suites via Vitest):
- Core tests: [schemas.test.ts](packages/core/tests/schemas.test.ts), [schedule.test.ts](packages/core/tests/schedule.test.ts), [coverage.test.ts](packages/core/tests/coverage.test.ts), [crawler.test.ts](packages/core/tests/crawler.test.ts), [evaluate.test.ts](packages/core/tests/evaluate.test.ts)
- API tests: [builderState.test.ts](apps/api/tests/builderState.test.ts)

**Best Order for a Beginner to Read the Code:**
1. [packages/core/src/schemas/kit.ts](packages/core/src/schemas/kit.ts) — learn the data shape first.
2. [packages/core/src/pipeline/orchestrator.ts](packages/core/src/pipeline/orchestrator.ts) — read the 9-step story top to bottom.
3. [packages/core/src/pipeline/coverage.ts](packages/core/src/pipeline/coverage.ts) & [schedule.ts](packages/core/src/pipeline/schedule.ts) — see how deterministic checks keep the LLM honest.
4. [apps/api/src/models/Kit.ts](apps/api/src/models/Kit.ts) & [services/builderState.ts](apps/api/src/services/builderState.ts) — understand `doc.kit` vs `doc.meta`.
5. [apps/api/src/services/kitRunner.ts](apps/api/src/services/kitRunner.ts) & [routes/kits.ts](apps/api/src/routes/kits.ts) — see how HTTP endpoints drive the queue and SSE stream.
6. [apps/web/src/app/kits/[id]/page.tsx](apps/web/src/app/kits/%5Bid%5D/page.tsx) — see how the UI subscribes to live progress and debounces edits.
