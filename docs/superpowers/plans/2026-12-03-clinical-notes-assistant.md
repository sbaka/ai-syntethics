# Clinical Notes Assistant Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A local web app that drafts SOAP notes from synthetic visit transcripts and answers cited questions over the record, measured by a 20-question evaluation.

**Architecture:** A FastAPI backend holds the synthetic record and an in-memory hybrid index (BM25 + Workers AI embeddings, fused with RRF, reranked by the Workers AI reranker). All model calls go through one Cloudflare REST client. A Vite React TypeScript frontend (shadcn + Tailwind, designed with the impeccable skill) consumes a typed API generated from FastAPI's OpenAPI schema.

**Tech Stack:** Python 3.12, uv, FastAPI, Pydantic v2, httpx, rank-bm25, numpy, sse-starlette · Node 20+, Vite, React 18/19, TypeScript, Tailwind v4, shadcn/ui, Plate (`platejs`) markdown editor, openapi-typescript, concurrently · Cloudflare Workers AI REST API.

**Spec:** `docs/superpowers/specs/2026-12-03-clinical-notes-assistant-design.md`

## Global Constraints

- **No unit or integration tests (user decision).** Each task is verified with the commands in its "Verify" steps. The 20-question eval is the project's measurement and is required.
- All AI calls go through `backend/app/ai/cloudflare.py` → `https://api.cloudflare.com/client/v4/accounts/{CF_ACCOUNT_ID}/ai/run/{model}`. No other module imports httpx for Cloudflare.
- Secrets come from `.env` only: `CF_ACCOUNT_ID`, `CF_API_TOKEN`. `.env` is gitignored, and `.env.example` is committed.
- Generation runs at temperature 0. Model IDs are pinned in `backend/app/config.py`.
- Copy rules: "SYNTHETIC DATA" appears wherever patient data shows. Notes are labelled "DRAFT: needs clinician review". The not-found string is exactly "Not found in the record". The out-of-scope line, verbatim: "Not covered: access controls, audit logs, HIPAA compliance, review by a real physician."
- Never write "HIPAA compliant" or variants. Never call the project a "demo" in the repo or the UI.
- No transcript text in logs. Log only model, latency and status.
- All UI work: invoke the `impeccable` skill before designing or restyling any screen.
- Windows/PowerShell: every command in this plan must run in PowerShell. No bash-only syntax in package scripts.
- Commits: the repo isn't initialised. Ask the user before `git init` or any commit.

## Review Focus

1. **Missing or wrong Cloudflare credentials:** expect a clear message at startup and a 503 with `{"detail": "Cloudflare credentials not configured"}`, not a traceback. The check lives in Task 1.
2. **The model returns malformed or partial JSON:** expect one retry, then a 502 `"Model returned an invalid response"`, and the UI shows a retryable error card. The check lives in Tasks 4 and 5.
3. **Brand vs. generic drug names and misspellings** ("Glucophage", "metformine"): retrieval should still find the metformin turns. An eval item covers this, in Task 6.
4. **A pasted transcript with no `Speaker:` prefixes:** every non-blank line becomes a turn with speaker `"Unknown"`, and a note is still generated. The check lives in Task 5.
5. **A 429 or 5xx in the middle of an eval run:** expect backoff, and an item that still fails is recorded as `error`. The run continues and the score counts it as incorrect. The check lives in Task 6.

---

## File Structure

```
.env.example
package.json                      root: "dev" runs backend + frontend via concurrently
README.md
docs/architecture.svg             (Task 12)
data/patient.json
data/visits/visit-01.json … visit-06.json
eval/questions.json
eval/results/latest.json          generated
backend/pyproject.toml
backend/app/main.py               FastAPI app, CORS, router include, startup index build
backend/app/config.py             Settings (pydantic-settings), model IDs, thresholds
backend/app/models.py             all Pydantic schemas shared by API + pipelines
backend/app/record.py             load patient + visits from data/
backend/app/ai/cloudflare.py      generate / embed / rerank
backend/app/ai/smoke.py           `python -m app.ai.smoke`
backend/app/retrieval/chunks.py   chunking
backend/app/retrieval/index.py    HybridIndex (BM25 + embeddings + cache + RRF + rerank)
backend/app/qa.py                 answer() pipeline + citation validation
backend/app/notes.py              draft_note() + transcript parser
backend/app/eval/__main__.py      CLI entry
backend/app/eval/runner.py        run_eval(), scoring
backend/app/api.py                routes
frontend/                         Vite app (structure in Task 7)
```

## Shared Interfaces (`backend/app/models.py`)

Every task uses these names exactly:

```python
class Turn(BaseModel): line: int; speaker: str; text: str
class Visit(BaseModel): id: str; date: date; visit_type: str; clinician: str; turns: list[Turn]
class VisitSummary(BaseModel): id: str; date: date; visit_type: str; clinician: str
class Patient(BaseModel): id: str; name: str; dob: date; sex: str; problems: list[str]
class Chunk(BaseModel): id: str; visit_id: str; visit_date: date; line_start: int; line_end: int; text: str
class ScoredChunk(BaseModel): chunk: Chunk; rerank_score: float
class Citation(BaseModel): visit_id: str; visit_date: date; line_start: int; line_end: int; quote: list[Turn]
class AskRequest(BaseModel): question: str
class AskResponse(BaseModel): found: bool; answer: str | None; citations: list[Citation]; retrieved: list[ScoredChunk]
class NoteStatement(BaseModel): text: str; source_lines: list[int]; supported: bool
class SoapNote(BaseModel): subjective: list[NoteStatement]; objective: list[NoteStatement]; assessment: list[NoteStatement]; plan: list[NoteStatement]
class NoteRequest(BaseModel): visit_id: str | None = None; transcript: str | None = None   # exactly one
class NoteResponse(BaseModel): status: Literal["DRAFT"]; visit_id: str | None; turns: list[Turn]; note: SoapNote
class EvalItemResult(BaseModel): id: str; question: str; expected_found: bool; got_found: bool | None; answer: str | None; citations: list[Citation]; answer_ok: bool; citation_ok: bool; correct: bool; error: str | None
class EvalSummary(BaseModel): run_at: datetime; models: dict[str, str]; threshold: float; total: int; overall: float; answer_accuracy: float; citation_accuracy: float; not_found_accuracy: float; items: list[EvalItemResult]
```

---

### Task 1: Backend scaffold, config and Cloudflare client

**Files:**
- Create: `backend/pyproject.toml`, `backend/app/__init__.py`, `backend/app/config.py`, `backend/app/models.py` (all schemas above), `backend/app/ai/__init__.py`, `backend/app/ai/cloudflare.py`, `backend/app/ai/smoke.py`, `backend/app/main.py`, `.env.example`, `.gitignore`

**Interfaces:**
- Produces:
  - `class CloudflareAI` with `async generate(messages: list[dict], json_schema: dict | None = None, max_tokens: int = 1500) -> str`, `async embed(texts: list[str]) -> list[list[float]]` (batches of ≤ 50), `async rerank(query: str, docs: list[str]) -> list[tuple[int, float]]` (index and score, sorted by score descending).
  - `class CloudflareNotConfigured(Exception)`, `class ModelResponseError(Exception)`.
  - `get_ai() -> CloudflareAI` (FastAPI dependency, a singleton).
  - `settings` with `cf_account_id`, `cf_api_token`, `model_generate`, `model_embed`, `model_rerank`, `not_found_threshold: float = 0.0` (calibrated in Task 6), `data_dir`, `eval_dir`, `cache_dir`.

- [ ] **Step 1:** `uv init` in `backend/`, then add deps: `fastapi uvicorn[standard] pydantic-settings httpx rank-bm25 numpy sse-starlette` and dev deps `ruff mypy`. Settings read `../.env`.
- [ ] **Step 2:** Check the current Workers AI catalog (Cloudflare docs, or `GET /accounts/{id}/ai/models/search`) and pin the model IDs in `config.py`. Defaults to confirm: generate `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, embed `@cf/baai/bge-m3`, rerank `@cf/baai/bge-reranker-base`. Record the input/output shape of each model in a docstring in `cloudflare.py`.
- [ ] **Step 3:** Implement `CloudflareAI`. Use one shared `httpx.AsyncClient` with a 60 s timeout, Bearer auth, and temperature 0 for generate. When `json_schema` is given, send `response_format={"type":"json_schema","json_schema":schema}`. Retry 429/5xx up to 4 times with exponential backoff (1, 2, 4, 8 s). Raise `CloudflareNotConfigured` when credentials are empty. Log `model`, `status` and `ms` only.
- [ ] **Step 4:** In `main.py`, add an exception handler that maps `CloudflareNotConfigured` → 503 `{"detail": "Cloudflare credentials not configured"}` and `ModelResponseError` → 502 `{"detail": "Model returned an invalid response"}`. Add CORS for `http://localhost:5173` and `GET /api/health`.
- [ ] **Step 5:** `smoke.py` calls each method once and prints the embedding dimension, the rerank order and a one-line generation.
- [ ] **Verify:** `uv run python -m app.ai.smoke` prints a dimension (e.g. 1024), rerank tuples and text. With `CF_API_TOKEN` blank it prints the not-configured message without a traceback. `uv run ruff check .` and `uv run mypy app` are clean.

### Task 2: Synthetic record and record API

**Files:**
- Create: `data/patient.json`, `data/visits/visit-01.json` … `visit-06.json`, `backend/app/record.py`, `backend/app/api.py`
- Modify: `backend/app/main.py` (include router)

**Interfaces:**
- Consumes: `Patient`, `Visit`, `VisitSummary`.
- Produces: `load_patient() -> Patient`, `load_visits() -> list[Visit]` (sorted by date ascending), `get_visit(visit_id: str) -> Visit` (raises 404). Routes `GET /api/patient`, `GET /api/visits` → `list[VisitSummary]`, `GET /api/visits/{id}` → `Visit`.

- [ ] **Step 1: Write the record.** The patient is fictional: "Maren Ostby", DOB 1968-04-17, F. Problems: type 2 diabetes, hypertension, hyperlipidaemia. Six visits from 2025-03 to 2026-08, 35–60 turns each, speakers `Clinician` / `Patient`, natural dialogue with some small talk. Facts that must exist, each in exactly one place unless noted:
  - V1 (2025-03-04, new patient): A1c 8.4%, BP 148/92, starts metformin 500 mg BID, starts lisinopril 10 mg daily, penicillin allergy (hives) mentioned once.
  - V2 (2025-06-10, follow-up): GI upset on metformin, switched to metformin ER 500 mg BID, BP 138/86.
  - V3 (2025-09-12, follow-up): A1c 7.6%, metformin ER increased to 1000 mg BID, lisinopril increased to 20 mg, referral to podiatry for foot numbness.
  - V4 (2025-12-02, acute): sore throat, rapid strep negative, supportive care, no antibiotics (because of the allergy context).
  - V5 (2026-03-18, follow-up): A1c 7.1%, dry cough attributed to lisinopril, switched to losartan 50 mg, atorvastatin 20 mg started (LDL 142).
  - V6 (2026-08-05, follow-up): A1c 6.8%, BP 128/80, podiatry report reviewed, continue current meds, plan for retinal exam.
  - Absent from the record (for not-found items): vaccines, family history of cancer, insulin, any imaging, smoking status.
- [ ] **Step 2:** Implement the loader (read once and cache) and the routes.
- [ ] **Verify:** `uv run uvicorn app.main:app --reload`, then `curl http://localhost:8000/api/visits` returns 6 summaries in date order, and `/api/visits/visit-03` returns turns with lines numbered 1…n with no gaps.

### Task 3: Hybrid retrieval index

**Files:**
- Create: `backend/app/retrieval/__init__.py`, `backend/app/retrieval/chunks.py`, `backend/app/retrieval/index.py`, `backend/app/retrieval/debug.py`
- Modify: `backend/app/main.py` (build the index in lifespan, store it on `app.state.index`)

**Interfaces:**
- Consumes: `load_visits()`, `CloudflareAI.embed`, `CloudflareAI.rerank`.
- Produces:
  - `chunk_visit(visit: Visit, window: int = 4, overlap: int = 1) -> list[Chunk]`. The chunk id is `f"{visit.id}:{line_start}-{line_end}"`, and each chunk's text is prefixed with `"[{visit.date} · {visit.visit_type}]\n"` and then `"{speaker}: {text}"` per line.
  - `class HybridIndex` with `async build(visits: list[Visit]) -> None` and `async search(query: str, k_each: int = 20, top_n: int = 6) -> list[ScoredChunk]`.
  - `get_index(request) -> HybridIndex`.

- [ ] **Step 1:** Write the chunker.
- [ ] **Step 2:** In `build`, BM25 tokenisation is lowercase alphanumerics. Embeddings are cached in `backend/.cache/embeddings.json`, keyed by `sha256(model + text)`. Only missing chunks are embedded, and vectors are stored as a numpy matrix normalised for cosine similarity.
- [ ] **Step 3:** In `search`, take the top `k_each` from BM25 and the top `k_each` by cosine, fuse them with RRF (`score = Σ 1/(60 + rank)`), keep the top 20 fused, rerank them with `CloudflareAI.rerank`, and return the top `top_n` by `rerank_score`.
- [ ] **Step 4:** `debug.py` takes a query from argv and prints chunk ids with their rerank scores.
- [ ] **Verify:** `uv run python -m app.retrieval.debug "when was metformin increased"` puts `visit-03` first. `"Glucophage dose"` still surfaces metformin chunks in the top 3. A second run makes no embed calls (the cache is hit; log line count is 0 for embed).

### Task 4: Cited Q&A pipeline

**Files:**
- Create: `backend/app/qa.py`
- Modify: `backend/app/api.py` (`POST /api/ask`)

**Interfaces:**
- Consumes: `HybridIndex.search`, `CloudflareAI.generate`, `get_visit`.
- Produces: `async answer(question: str, index: HybridIndex, ai: CloudflareAI, threshold: float) -> AskResponse`.

- [ ] **Step 1:** Gate: if the top `rerank_score` is below `threshold`, return `found=False, answer=None, citations=[]` together with `retrieved`.
- [ ] **Step 2:** The prompt lists the chunks as `"[{visit_id} · {date}] L{line}: {speaker}: {text}"`. Rules: answer only from these lines. Include dates when the question is about time. If the lines don't answer it, set `found` false. JSON schema: `{found: bool, answer: string, citations: [{visit_id, line_start, line_end}]}`.
- [ ] **Step 3:** Parse the reply. On invalid JSON, retry once with "Return only valid JSON matching the schema", then raise `ModelResponseError`.
- [ ] **Step 4:** Validate: keep only citations whose `[line_start, line_end]` falls inside a retrieved chunk of the same visit, and fill `quote` from `get_visit`. If `found` is true but no citations remain, set `found=False` and `answer=None`.
- [ ] **Verify:** `curl -X POST localhost:8000/api/ask -H "Content-Type: application/json" -d '{"question":"When did we switch from lisinopril?"}'` returns found=true, an answer naming losartan and 2026-03-18, and a citation in visit-05. `"What vaccines has she had?"` returns found=false. Temporarily patching `generate` to return `"not json"` gives a 502 with the exact detail string.

### Task 5: Draft note pipeline

**Files:**
- Create: `backend/app/notes.py`
- Modify: `backend/app/api.py` (`POST /api/notes`)

**Interfaces:**
- Consumes: `get_visit`, `CloudflareAI.generate`.
- Produces: `parse_transcript(text: str) -> list[Turn]`, `async draft_note(turns: list[Turn], visit_id: str | None, ai: CloudflareAI) -> NoteResponse`.

- [ ] **Step 1:** `parse_transcript`: a line matching `^\s*([A-Za-z][\w .'-]{0,30}):\s*(.+)$` becomes a speaker turn. Any other non-blank line becomes a turn with speaker `"Unknown"`. Lines are numbered from 1.
- [ ] **Step 2:** The prompt includes the numbered turns. Rules: concise clinical SOAP, every statement cites the line numbers it comes from, no facts beyond the transcript. JSON schema mirrors `SoapNote`, without `supported`.
- [ ] **Step 3:** Set `supported = bool(source_lines) and all(1 <= l <= len(turns))`, and drop invalid line numbers from `source_lines`. Use the same retry → `ModelResponseError` behaviour as Task 4. The request validates that exactly one of `visit_id`/`transcript` is set (422 otherwise).
- [ ] **Verify:** POST `{"visit_id":"visit-05"}` gives four non-empty sections, with plan statements mentioning losartan and atorvastatin, each with source lines. POST `{"transcript":"patient reports headache for 3 days\nno fever\nadvised hydration"}` gives a note whose turns all have speaker `Unknown`.

### Task 6: Evaluation set, runner and threshold calibration

**Files:**
- Create: `eval/questions.json`, `backend/app/eval/__init__.py`, `backend/app/eval/runner.py`, `backend/app/eval/__main__.py`
- Modify: `backend/app/api.py` (`GET /api/eval/latest`, `POST /api/eval/run` as SSE), `backend/app/config.py` (calibrated threshold)

**Interfaces:**
- Consumes: `answer()`, `HybridIndex`, `CloudflareAI`.
- Produces: `async run_eval(index, ai, threshold: float, on_item: Callable[[EvalItemResult], Awaitable[None]] | None = None) -> EvalSummary` (writes `eval/results/latest.json` and `eval/results/{run_at:%Y%m%dT%H%M%S}.json`). CLI: `uv run python -m app.eval [--calibrate]`. The SSE events are `item` (an `EvalItemResult`) and `done` (an `EvalSummary`).

- [ ] **Step 1: Write the questions.** 20 items, of which 16 are in the record and 4 are not. Include: "When did we last change her diabetes medication?" (V3, `["1000"]`); "What was her most recent A1c?" (V6, `["6.8"]`); "Why was lisinopril stopped?" (V5, `["cough"]`); "What is she allergic to?" (V1, `["penicillin"]`); "Has her Glucophage dose changed?" (V2/V3, `["1000"]`, the brand-name case); "Was she referred anywhere?" (V3, `["podiatry"]`); "What was the strep test result?" (V4, `["negative"]`); 9 more across BP, statin, ER switch and the retinal exam plan. Not-found items: vaccines, smoking status, family history of cancer, insulin.
- [ ] **Step 2:** Scoring follows the spec exactly. `answer_ok`: `got_found == expected_found` and, for in-record items, every `answer_contains` term is in the normalised answer (lowercase, collapsed whitespace, `–`→`-`). `citation_ok`: for in-record items, at least one citation visit is in `visit_ids`; for not-found items it is true when no citations are given. `correct = answer_ok and citation_ok`. An item that raises gets `error=str(e)` and `correct=False`, and the run continues.
- [ ] **Step 3:** The metrics are `overall` = correct/total, `answer_accuracy` and `citation_accuracy` over the 16 in-record items, and `not_found_accuracy` over the 4.
- [ ] **Step 4:** `--calibrate` runs retrieval only (no generation) for all 20 items and sets the threshold to the midpoint between the highest not-found top score and the lowest in-record top score. If the two overlap, it picks the value that maximises correct gating. It prints the chosen threshold, which is written to `config.py` as `not_found_threshold`.
- [ ] **Step 5:** Add the SSE endpoint (sse-starlette), with one run at a time (409 if one is already running).
- [ ] **Verify:** `uv run python -m app.eval --calibrate` prints the threshold. `uv run python -m app.eval` prints a table and the four metrics and writes `eval/results/latest.json`. A second run gives the same `overall`. `curl -N -X POST localhost:8000/api/eval/run` streams 20 `item` events and then `done`.

### Task 7: Frontend scaffold and design direction

**Files:**
- Create: `frontend/` (Vite react-ts), `frontend/src/lib/api.ts`, `frontend/src/lib/api-types.ts` (generated), `package.json` (root), `DESIGN.md` (produced by impeccable)

**Interfaces:**
- Produces:
  - `api` with `getPatient()`, `getVisits()`, `getVisit(id)`, `ask(question)`, `draftNote(req)`, `getLatestEval()`, `runEval(onItem, onDone)` (EventSource-style fetch stream), all typed from `api-types.ts`. The base URL is `/api`, through the Vite proxy to `:8000`.
  - Root scripts: `dev` (concurrently: `uv --directory backend run uvicorn app.main:app --reload` and `npm --prefix frontend run dev`) and `gen:api` (`openapi-typescript http://localhost:8000/openapi.json -o frontend/src/lib/api-types.ts`).

- [ ] **Step 1:** `npm create vite@latest frontend -- --template react-ts`, set up Tailwind v4, then `npx shadcn@latest init`. Add the components: button, card, badge, tabs, textarea, input, scroll-area, separator, tooltip, table, skeleton, sonner, resizable.
- [ ] **Step 2:** Add the Vite proxy `/api → http://localhost:8000`, then the frontend scripts `lint`, `typecheck` (`tsc -b --noEmit`) and `gen:api`.
- [ ] **Step 3:** **Invoke the `impeccable` skill** to set the visual direction for the workspace in the spec: clinical-calm, highly legible, restrained colour, light theme. Record the tokens (type scale, colours, radii, spacing, motion) in `DESIGN.md` and map them into the Tailwind/shadcn CSS variables.
- [ ] **Verify:** `npm run dev` at the root starts both servers. The page loads at `localhost:5173`, `npm --prefix frontend run typecheck` and `lint` are clean, and `api-types.ts` contains `AskResponse`.

### Task 8: Workspace shell, patient rail and transcript pane

**Files:**
- Create: `frontend/src/App.tsx`, `frontend/src/components/workspace/{PatientRail,TranscriptPane,SafetyFooter}.tsx`, `frontend/src/state/selection.ts`

**Interfaces:**
- Produces: a selection store (React context, or zustand if preferred) `{ visitId: string | null; highlight: { visitId: string; lines: number[] } | null; setVisit(id); highlightLines(visitId, lines) }`. Every view uses it to drive the transcript pane.

- [ ] **Step 1:** Invoke `impeccable` for the shell layout. It is a three-pane resizable layout as in the spec sketch, with tabs Ask / Draft note / Evaluation in the centre.
- [ ] **Step 2:** `PatientRail` shows the patient summary with a "SYNTHETIC DATA" badge, the problem list and the visits list (date, type), and selecting a visit sets `visitId`.
- [ ] **Step 3:** `TranscriptPane` shows numbered lines and speaker labels. Highlighted lines get an accent bar and are scrolled into view smoothly, and the highlight changes animate (and respect reduced motion).
- [ ] **Step 4:** `SafetyFooter` shows the exact copy from the Global Constraints.
- [ ] **Verify:** clicking each visit shows its transcript, and calling `highlightLines("visit-03",[13,14])` from devtools scrolls to those lines and highlights them. Typecheck and lint are clean.

### Task 9: Ask view

**Files:**
- Create: `frontend/src/components/ask/{AskView,AnswerCard,CitationChip,RetrievalPanel}.tsx`

- [ ] **Step 1:** Invoke `impeccable` for the Ask view states: empty with suggested questions (4 taken from the eval set), loading, answer, not found, error.
- [ ] **Step 2:** On submit, call `api.ask`. When there is an answer, render the text with citation chips `V{n} · L{a}–{b}`. The first citation is highlighted automatically, and clicking a chip highlights its lines. When nothing is found, show the calm "Not found in the record" state. Errors show a retryable card with the server detail. "Show retrieval" toggles `RetrievalPanel` (chunk id, rerank score).
- [ ] **Verify:** "When did we switch from lisinopril?" shows the answer, and the transcript jumps to the cited visit-05 lines. "What vaccines has she had?" shows the not-found state. Stopping the backend shows the error card.

### Task 10: Draft note view with Markdown editor

**Files:**
- Create: `frontend/src/components/notes/{NoteView,SoapSection,NoteEditor}.tsx`, `frontend/src/lib/note-markdown.ts`

**Interfaces:**
- Produces: `noteToMarkdown(note: SoapNote, visitLabel: string | null) -> string`. Its output starts with `> **DRAFT: needs clinician review**`, then has `## Subjective` … `## Plan` sections of bullet statements, each ending in `[L{lines}]`, with unsupported statements suffixed ` _(unsupported)_`.

- [ ] **Step 1:** Invoke `impeccable` for the note view: source picker (visit select or paste), generate button, the generated state, and the edit state.
- [ ] **Step 2:** `SoapSection` shows the statements. Hovering or clicking one highlights its `source_lines` in the transcript pane (for a pasted transcript, the pane shows the parsed turns). Unsupported statements get a warning style. The DRAFT badge stays visible.
- [ ] **Step 3:** Install Plate through the shadcn registry. Check the current command at platejs.org; the expected form is `npx shadcn@latest add @plate/editor-basic` or the equivalent, plus `@platejs/markdown`. `NoteEditor` is seeded with `noteToMarkdown(...)` and has buttons for copy as Markdown and download `.md`. Leaving edit mode keeps the edited Markdown in the component state.
- [ ] **Verify:** generating for visit-05 shows the four sections, and hovering a plan statement highlights the losartan lines. Edit opens Plate with the Markdown including the DRAFT line, and copying gives valid Markdown. Pasting a free-text transcript works.

### Task 11: Evaluation view

**Files:**
- Create: `frontend/src/components/eval/{EvalView,ScoreHeader,EvalTable}.tsx`

- [ ] **Step 1:** Invoke `impeccable` for the eval view: a headline overall score, four metric tiles, and a per-question table.
- [ ] **Step 2:** On load, call `getLatestEval` (an empty state if there is none). "Run evaluation" streams via `api.runEval` and fills the rows as they arrive, with a progress count. A 409 shows "An evaluation is already running". Clicking a row's citation highlights it in the transcript.
- [ ] **Verify:** the view shows the latest results matching `eval/results/latest.json`, and a run streams 20 rows and updates the header when it finishes.

### Task 12: README, architecture diagram and final pass

**Files:**
- Create: `README.md`, `docs/architecture.svg`, `docs/screenshots/*.png`
- Modify: `CLAUDE.md` (fill in the Commands section)

- [ ] **Step 1:** `docs/architecture.svg` shows the frontend → FastAPI → {record, HybridIndex (BM25 + embeddings → RRF → reranker), QA, notes, eval} → Workers AI.
- [ ] **Step 2:** README sections: title and one-line description; a "SYNTHETIC DATA" notice; screenshots; the evaluation table (from `latest.json`, with the model IDs and threshold); how it works (retrieval, the not-found gate, citation validation, cited drafts); running locally (prerequisites: uv, Node 20+, a Cloudflare account ID and an API token with Workers AI permission; then `cp .env.example .env`, `npm install`, `npm run dev`, `uv --directory backend run python -m app.eval`); design decisions; limitations (a small eval, the threshold calibrated on the eval set, synthetic single patient, plus the out-of-scope line verbatim). No "demo" and no "HIPAA compliant".
- [ ] **Step 3:** Update the `CLAUDE.md` Commands section with the real commands.
- [ ] **Verify:** `Get-ChildItem README.md, frontend/src, backend/app -Recurse -File | Select-String -Pattern 'demo|HIPAA[- ]compliant'` finds nothing. A fresh clone with only `.env` filled in starts with `npm run dev`, and the eval numbers match the README.
