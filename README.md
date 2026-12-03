# Trao Prep — Personalized Interview Preparation Kit Platform

Trao Prep turns a pasted job description, a company website URL, and the number of days before an interview into a structured, verifiable, and fully editable interview preparation kit — complete with a grounded company brief, requirement-mapped question bank, active-recall flashcards, a deterministic study schedule, and a readiness/weak-spots report.

---

## Tech Stack & Justification

| Layer | Choice | Notes |
| --- | --- | --- |
| **Language** | TypeScript (ES2022 / NodeNext) | Enforces strict Appendix A & B contracts across frontend, backend, and CLI. |
| **Frontend** | Next.js 15 (App Router) + Tailwind CSS | Matches preferred stack; modular builder workspace with optimistic local edits and keyboard-accessible practice mode. |
| **Backend** | Node.js + Express | Matches preferred stack; decoupled from core pipeline so HTTP & batch CLI run the exact same code. |
| **Database** | MongoDB (Mongoose) | Matches preferred stack; stores kit documents, builder provenance metadata, practice intervals, and 24h TTL crawl cache. |
| **Scraping** | Native `fetch` + `cheerio` + custom `robots.txt` parser | Zero heavy headless browser dependencies; works reliably on clean clones and local mock servers (`http://localhost:...`). |
| **LLM Provider** | **Google Gemini (`gemini-2.5-flash`)** primary + **Groq (`llama-3.3-70b-versatile`)** fallback | Genuine free tiers with sliding-window RPM/TPM rate limiting and `429` exponential backoff. |
| **Validation & Testing** | Zod + Vitest | Strict runtime schema & referential integrity validation; fast automated test suite. |

---

## High-Level Architecture

```
packages/core   ──▶ Pure research, crawling, LLM gateway, coverage loop, deterministic scheduler, Zod schemas, & `evaluate` CLI
apps/api        ──▶ Express REST API, JWT HttpOnly cookie auth, async job queue + SSE progress, builder provenance & MongoDB
apps/web        ──▶ Next.js UI (Auth, Dashboard, Single/Batch Input, Live SSE Progress, Builder, Practice Mode, Print Sheet)
```

**Key architectural rule:** `packages/core` has zero dependency on Express or MongoDB. Both `apps/api` and `npm run evaluate` invoke the exact same `generateInterviewKit()` pipeline.

---

## Setup & Running Locally

### 1. Install dependencies (clean clone)
```bash
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env` and fill in your credentials:
```bash
cp .env.example .env
```

Required variables:
- `GEMINI_API_KEY`: Free-tier API key from [Google AI Studio](https://aistudio.google.com/apikey) (and/or `GROQ_API_KEY` from [GroqCloud](https://console.groq.com/keys)).
- `MONGODB_URI`: MongoDB connection string (local or MongoDB Atlas M0 free tier).
- `JWT_SECRET`: Random 32+ char string for signing session tokens.

Optional variables:
- `GEMINI_MODEL` (default `gemini-2.5-flash`), `GROQ_MODEL` (default `llama-3.3-70b-versatile`), `LLM_PROVIDER` (`auto` | `gemini` | `groq`).
- `LLM_MAX_RPM` (default `10`), `LLM_MAX_TPM` (default `120000`).
- `PORT` (default `4000`), `CORS_ORIGIN` (default `http://localhost:3000`), `NEXT_PUBLIC_API_URL` (default `http://localhost:4000`).
- `COOKIE_SECURE` (`true` for HTTPS cross-origin deployments) & `COOKIE_SAME_SITE` (`lax` locally, `none` for cross-origin Vercel + Render).
- `ALLOW_LOCAL_FETCH` (`false` in production API to enforce SSRF protection; `npm run evaluate` enables local test targets automatically).

### 3. Run the Batch CLI Entry Point (Section 9)
```bash
npm run evaluate -- --input examples/sample-cases.json --output kits.out.json
```
This reads `[{ id, jd, company_url, days }]`, executes the full shared pipeline on each case sequentially with rate-limit protection, continues if an individual case fails, and writes Appendix B JSON to `--output`.

### 4. Run the Web Application Locally
```bash
# Terminal 1 (or single command `npm run dev`)
npm run dev:api
# Terminal 2
npm run dev:web
```
Open `http://localhost:3000`.

### 5. Run Automated Tests & Typechecks
```bash
npm test
npm run typecheck
```

---

## Deployment Guide (Free Tiers)

1. **Database**: MongoDB Atlas M0 Free Cluster (`MONGODB_URI`).
2. **Backend (`apps/api`)**: Deploy to **Render** or **Railway** (Node service):
   - Build command: `npm install && npm run build --workspace=packages/core && npm run build --workspace=apps/api`
   - Start command: `npm run start --workspace=apps/api`
   - Set env vars: `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `CORS_ORIGIN=https://<your-vercel-domain>`, `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=none`, `ALLOW_LOCAL_FETCH=false`.
3. **Frontend (`apps/web`)**: Deploy to **Vercel**:
   - Root Directory: `apps/web` (or monorepo root with workspace build)
   - Set env var: `NEXT_PUBLIC_API_URL=https://<your-api-domain>`.

---

## Research & Generation Pipeline

### Retrieval Approach & Sources Used
1. **SSRF & Content Guard (`packages/core/src/security/urlGuard.ts`)**:
   - Enforces `http:`/`https:`, resolves DNS to block private/loopback/link-local/cloud-metadata IPs in production web mode (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `::1`, `fc00::/7`), re-validates redirect hops, restricts content-types (`text/html`, `text/plain`, `application/xhtml+xml`), and caps response size (2 MB) and timeouts.
   - In `npm run evaluate`, `allowPrivateHosts` is enabled so local mock evaluation servers (e.g. `http://localhost:8099/acme/`) work seamlessly.
2. **Polite Dynamic Site Crawler (`packages/core/src/crawler/`)**:
   - Fetches `robots.txt` first and honors `Disallow` and bounded `Crawl-delay`.
   - Parses homepage HTML with `cheerio`, resolves **relative links** against the effective URL, and runs a **heuristic link ranker** (`linkRanker.ts`) scoring URL path segments, anchor text, and parent DOM context for hiring/engineering/about signals (`career`, `jobs`, `hiring`, `interview`, `handbook`, `engineering`, `culture`, `about`) while filtering out noise (`login`, `privacy`, `terms`, `.pdf`). No fixed list of hard-coded paths is assumed.
   - Crawls up to 6 pages (depth-2 discovery so links like `/handbook` → `/handbook/how-we-hire` are found) with per-host delays and retry/backoff on `429`/`5xx`. Unreachable pages or 404s are recorded as non-fatal warnings.
3. **Public Interview Discussion Sources (`packages/core/src/research/publicDiscussion.ts`)**:
   - **Hacker News Algolia Search API** (`hn.algolia.com/api/v1/search`) for engineering/interview discussions.
   - Best-effort **DuckDuckGo HTML** search fallback with company-name boundary matching and graceful skip if unavailable or rate-limited.

### Sequenced Pipeline Steps
1. **JD Extraction (`extractRoleAndRequirements`)**: Extracts role title, seniority, location, responsibilities, and `must`/`nice` requirements (`r1..rn`) strictly from the pasted JD. If the JD is a 2-line stub, sets `thin_jd: true` and refuses to invent unstated requirements.
2. **Site Crawl & Link Ranking (`crawlCompanySite`)**: Discovers company overview and hiring process pages.
3. **Public Discussion Lookup (`searchPublicDiscussions`)**: Collects external interview signals or records none found.
4. **Company Brief Synthesis (`synthesizeCompanyBrief`)**: Produces `company_brief` grounded strictly in retrieved pages and discussions, explicitly stating gaps if unreachable or missing, and enriches `source.location` when career pages specify it.
5. **Category-Specific Question Generation**: Detects role archetype (`fde-solutions`, `swe`, `ml-ai`, `product-eng`, `general`) and dispatches **separate LLM calls per category** (`technical`, `behavioural`, `system-design`, `company-fit`), passing prior category prompts (`existingPromptsToAvoid`) to prevent duplication and generating coding/debugging drills (`code_snippet`), grading rubrics (`rubric`), and follow-up probes (`follow_ups`).
6. **Deterministic Coverage Check + Repair Loop (`analyzeCoverage`)**: Pure TypeScript code checks `role.requirements` against `questions[*].requirement_ids`. Up to `MAX_PASSES = 3` targeted repair passes generate missing questions for uncovered IDs (`must` prioritized, then `nice`).
   - *Why max 3 passes?* Pass 1 checks the initial draft; Pass 2 closes gaps found across categories; Pass 3 acts as a safety net for any stubborn `must` IDs without risking unbounded free-tier token exhaustion.
7. **Active-Recall Flashcards & Role Playbook**: Generates non-duplicate flashcards (`concept`, `tradeoff`, `company-fact`, `behavioral-cue`) plus a single-call `playbook` (interview rounds, curated study resources, and grounded questions to ask interviewers).
8. **Deterministic Schedule Allocation (`allocateSchedule`)**: Pure arithmetic allocator (zero LLM) producing balanced daily `question_ids`, `study_tasks`, and integer `minutes`.
9. **Integrity Validation (`validateKitIntegrity`)**: Zod + referential integrity check before persistence or output.

---

## State Representation: Generated, Edited, and Pinned Items

To satisfy Appendix A cleanly while solving section-regeneration without clobbering user work, `KitDocument` stores `kit` (exact Appendix A shape) alongside a companion `meta` provenance map:

```ts
meta: {
  companyBrief: { origin: "generated" | "user", edited: boolean, pinned: boolean, updatedAt },
  questions:    Record<questionId,  { origin: "generated" | "user", edited: boolean, pinned: boolean, order, updatedAt }>,
  flashcards:   Record<flashcardId, { origin: "generated" | "user", edited: boolean, pinned: boolean, order, updatedAt }>,
  practice:     Record<flashcardId, { confidence: 1 | 2 | 3, attempts, lastPracticedAt, nextDueAt }>,
  storyBank:    Array<{ id, title, context, situation, task, action, result, requirement_ids, updatedAt }>,
  mockAttempts: Record<questionId,  Array<{ score, verdict, strengths, gaps, nextFollowUp, modelTip }>>
}
```

- **Optimistic Inline Editing**: Keystrokes, drags, and category moves update React state immediately and debounce (`650ms`) into `PATCH /api/kits/:id` (never round-tripping per keystroke). Any edit marks `edited: true`; manual additions mark `origin: "user"` and `pinned: true`.
- **Section Regeneration (`POST /api/kits/:id/regenerate`)**:
  - Regenerating `company_brief` leaves all questions, flashcards, and schedule untouched (and prompts confirmation if the brief is pinned).
  - Regenerating a single `questions` category preserves **all other categories** and **every question in the target category where `origin === "user" || edited === true || pinned === true`**. Only unpinned, unedited generated questions in that category are replaced, passing preserved prompts to avoid duplication, followed by deterministic coverage and schedule updates.

---

## Schedule Allocation & Practice Ordering

### Deterministic Schedule (`allocateSchedule`)
1. Every question is scored deterministically: `+1000` if it covers any `must` requirement, `+100` per `must` requirement covered, `+30 * difficulty`, plus category priority weight.
2. Questions are sorted descending so **harder and `must`-have material lands earlier**.
3. If `days_available <= questions.length` (including **1-day** crams), questions distribute proportionally across all `days_available` days with front-loaded priority.
4. If `days_available > questions.length` (up to **60-day** plans), unique questions populate the first ~65% of days and remaining days receive structured **Spaced Review** & **Final Light Recap** blocks referencing existing `question_ids`—guaranteeing `days.length === days_available`, every `must` requirement appears in the schedule, and every `minutes` value is a positive integer.

### Practice Mode Ordering
Flashcards are sorted for the next session by a confidence-weighted spaced-repetition score:
- Unpracticed cards surface first (with `must`-linked cards prioritized).
- `1 (Needs Work)` sets `nextDueAt = now + 4h` (resurfaces immediately at the front).
- `2 (Getting There)` sets `nextDueAt = now + 1d * min(3, attempts)`.
- `3 (Confident)` sets `nextDueAt = now + 3d * min(4, attempts)`.

---

## Creative & Practical Interview Features

Candidates need more than static Q&As to pass real-world loops:
- **Interactive Text Mock Coach (`POST /api/kits/:id/mock-evaluate`)**: Write timed responses (prose, STAR bullets, or code fixes) and receive 1–5 rubric scoring, strengths/gaps, and a dynamic **Turn-2 interviewer follow-up probe**.
- **STAR Story Bank + Coverage Matrix**: Draft 3–5 personal project stories, map them to `role.requirements`, see unmapped `must` gaps, and run AI specificity critiques (`POST /api/kits/:id/stories/feedback`).
- **Role-Specific Playbook**: Tailored loop rounds (verified vs inferred), actionable study resources, and grounded "Questions to Ask Interviewers".
- **Weak Spots & Readiness Report + 1-Page Cheat Sheet**: Combines requirement priority (`must` weighted 2× `nice`), question coverage, flashcard confidence, Mock Coach scores, and STAR story coverage into a **Readiness Score (0–100%)** and printable `@media print` cheat sheet.

---

## Long-Running Jobs, Edge Cases & Trade-Offs

- **Long-running & Mid-Run Failures**: `POST /api/kits` returns `202 Accepted` immediately, runs generation in a bounded FIFO queue (`concurrency = 1` to protect free-tier RPM/TPM), persists step history in MongoDB, and streams progress via **SSE (`/api/kits/:id/stream`)** with polling fallback. If an LLM step fails after retries/fallback, the kit transitions to `failed` with a structured error code.
- **Duplicate Submissions**: `submissionHash = sha256(normalized_url + normalized_jd)` deduplicates identical `(jd, company_url, days)` requests (unless `forceNew: true` is checked), and `CrawlCache` caches site crawls for 24 hours.
- **Edge Cases**:
  - *Unreachable / 404 / timeout company URL*: Recorded in `warnings` & `source.research_warnings`; generates an honest brief (`sources: []`) rather than failing or fabricating.
  - *No hiring page / no public discussion*: Explicitly reported in `company_brief`.
  - *2-line stub JD*: `thin_jd: true` keeps requirements/questions modest and grounded.
  - *Invalid JSON / 429 rate limits*: `LlmGateway` uses sliding-window RPM/TPM throttling, parses `Retry-After` / Gemini `retryDelay`, runs exponential backoff, falls back from Gemini to Groq, and performs up to 2 Zod-guided JSON repair retries.
- **Prompt Injection Defense**: All pasted JDs and crawled text are wrapped in `<untrusted_data>` delimiters with explicit system instructions treating enclosed text strictly as data.
- **Known Limitations**:
  - Static HTML crawler (`fetch` + `cheerio`) will not execute client-side-only SPAs that render zero initial HTML without SSR.
  - Free-tier LLM rate limits bound concurrent multi-kit throughput; `concurrency = 1` trades raw parallelism for reliability under 10–15 RPM limits.
