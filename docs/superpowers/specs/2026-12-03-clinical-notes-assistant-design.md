# Clinical Notes Assistant: Design

Date: 2026-12-03
Status: approved 2026-12-03

## Intent

This is a local web app for one clinician. It turns visit transcripts into draft SOAP notes and answers questions about a patient's past visits. Every claim in an answer or a note points back to the exact transcript lines it came from. When the record doesn't contain the answer, the app says so and does not guess. A fixed evaluation set measures how often it gets this right, and that score is the project's headline result.

The project must read as serious, professional engineering, and the interface as elegant. The data is synthetic and the app says so. It is not presented as a toy.

## Goals

1. **Transcript → draft note.** Generate a SOAP note from a visit transcript. The note is always labelled **DRAFT: needs clinician review**. Each statement in the note links to the transcript lines that support it.
2. **Cited Q&A.** Answer a question over all of the patient's visits. Each answer gives the source visit(s), and the UI highlights the cited lines in the transcript. When the record has no answer, the app returns **"Not found in the record"**.
3. **Evaluation.** 20 questions with known answers, of which 4 are deliberately absent from the record. One command runs them and writes a results file. The UI also shows the latest results.
4. **Elegant, professional UI**, designed with the impeccable skill.

## Non-goals

- Unit or integration tests (excluded by decision).
- Deployment or hosting. The app runs locally only.
- Speech-to-text. The input is text transcripts.
- Multiple patients, authentication, user accounts.
- Access controls, audit logs, HIPAA compliance, review by a real physician. These are stated as out of scope in a single line in the README and the UI footer.

## Anti-goals (it fails if…)

- An answer cites lines that don't support it, or invents a fact that isn't in the record.
- Anything says or suggests "HIPAA compliant".
- The repo or UI keeps calling it a demo or practice project.
- The README score can't be reproduced by running the eval command.

## Constraints

- **Backend:** Python, FastAPI.
- **Frontend:** React + TypeScript, Vite, Tailwind, shadcn/ui.
- **All AI calls** (generation, embeddings, reranking) go to the **Cloudflare Workers AI REST API** (`https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/run/{model}`), configured by `CF_ACCOUNT_ID` and `CF_API_TOKEN` in `.env`.
- Windows dev machine. Startup commands must work in PowerShell.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | Plain RAG: embed chunks, top-k, answer with citations, abstain below a similarity threshold | Simplest. Weak on exact drug names and doses, and on "latest/first" questions |
| **B (chosen)** | **Hybrid retrieval: BM25 + embeddings, merged and then reranked by the Workers AI reranker. Chunks carry visit dates. The "not found" decision uses the reranker score plus model abstention** | Precise on exact terms, reliable citations. One extra model call per question |
| C | Extract structured facts (meds, vitals, diagnoses) into a timeline first, then answer over facts + chunks | Strongest on "when did X change", but the most moving parts, and extraction errors compound |

Cloudflare Vectorize was rejected. With about 100 chunks an in-memory index is enough, it keeps the eval reproducible, and it avoids extra infrastructure.

## Design

### Data (`data/`)

- One fictional patient, `patient.json`: name, DOB, a short problem list. Clearly fictional.
- 6 visit transcripts, `visits/visit-0N.json`, spanning roughly 18 months. Each has `id`, `date`, `visit_type`, `clinician`, and `turns: [{line, speaker, text}]` with stable line numbers.
- The storyline is designed so the eval has real material: a medication started, its dose changed, later switched; trending vitals (BP, A1c); a referral; an allergy mentioned once; one visit for an unrelated acute problem.
- Draft notes are **not** part of the searchable record. Q&A runs over transcripts only.

### Indexing (at backend startup)

- **Chunking:** a window of 3–4 consecutive speaker turns with 1 turn of overlap. Each chunk keeps `visit_id`, `visit_date`, `line_start`, `line_end` and its text.
- **Embeddings:** Workers AI embedding model. Vectors are cached to `backend/.cache/embeddings.json`, keyed by the hash of the chunk text and the model name, so a restart doesn't make any calls.
- **BM25:** built in memory (`rank-bm25`).

### Q&A pipeline (`POST /api/ask`)

1. Retrieve the top 20 from BM25 and the top 20 from embeddings, and merge them with reciprocal rank fusion.
2. Rerank the merged set with the Workers AI reranker and keep the top 6.
3. **Gate:** if the best rerank score is below a threshold (calibrated on the eval set and stored in config), return `found: false` without calling the LLM.
4. Otherwise, send the chunks to the LLM with visit dates and line numbers. The prompt asks for JSON: `{found, answer, citations: [{visit_id, line_start, line_end}]}`, and instructs it to answer only from the given lines and set `found: false` when they don't answer the question.
5. **Validate citations on the server:** each cited range must fall within a chunk that was sent. Invalid citations are dropped, and if none remain the response becomes `found: false`.
6. The response includes the answer, the citations with the quoted line text, and the retrieved chunks with their scores (for an optional "show retrieval" panel).

### Draft note (`POST /api/notes`)

- Input: a stored `visit_id`, or pasted transcript text (parsed into numbered turns).
- The LLM returns JSON with sections S, O, A, P. Each section is a list of statements `{text, source_lines: [..]}`.
- The server checks that every source line exists. A statement with no valid source is kept but flagged "unsupported" in the UI.
- Always returned with `status: "DRAFT"`.

### Evaluation (`eval/`)

- `eval/questions.json`: 20 items `{id, question, expected: {found, answer_contains: [...], visit_ids: [...]}}`, of which 4 have `found: false`.
- Command: `python -m app.eval` (run from `backend/`). It calls the same pipeline in-process.
- **Scoring is deterministic, with no LLM judge:**
  - In-record items: correct when `found` matches, every `answer_contains` term appears (case-insensitive, normalised), and at least one citation is from an expected visit.
  - Not-found items: correct when `found: false`.
- It reports overall accuracy, answer accuracy, citation accuracy and not-found accuracy.
- Writes `eval/results/latest.json` plus a timestamped copy. The README shows the latest numbers.
- Generation runs at temperature 0 with pinned model IDs, so reruns are stable.

### Workers AI client (`backend/app/ai/cloudflare.py`)

- The only module that talks to Cloudflare. It has three functions: `generate(messages, json_schema?)`, `embed(texts)`, `rerank(query, docs)`.
- It uses `httpx` with a timeout, retries on 429/5xx with backoff, and clear errors when credentials are missing.
- Model IDs live in `config.py`. Initial picks (the builder checks they are current in the Workers AI catalog): `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (generation, JSON mode), `@cf/baai/bge-m3` or `@cf/baai/bge-base-en-v1.5` (embeddings), `@cf/baai/bge-reranker-base` (rerank).
- Nothing is logged except request metadata (model, latency, token counts). No transcript text goes to the logs.

### API

`GET /api/patient` · `GET /api/visits` · `GET /api/visits/{id}` · `POST /api/ask` · `POST /api/notes` · `GET /api/eval/latest` · `POST /api/eval/run` (runs the eval and streams progress over SSE).
The frontend's TypeScript types are generated from FastAPI's OpenAPI schema with `openapi-typescript`, so the contract is typed end to end.

### Frontend

The layout is one workspace with a left rail, a centre pane and a right pane:

```
┌──────────┬───────────────────────────────┬──────────────────────┐
│ Patient  │  Ask  |  Draft note  |  Eval  │  Transcript          │
│ summary  │                               │  Visit 4 · 2025-09-12│
│          │  Q: When was metformin        │  12 Dr: …            │
│ Visits   │     increased?                │▌13 Pt: …  (cited)    │
│ ● V6     │  A: Increased to 1000 mg BID  │▌14 Dr: …  (cited)    │
│ ○ V5     │     on 2025-09-12 [V4 L13–14] │  15 …                │
│ …        │                               │                      │
├──────────┴───────────────────────────────┴──────────────────────┤
│ SYNTHETIC DATA · Drafts require clinician review · Not covered: │
│ access controls, audit logs, HIPAA compliance, physician review │
└─────────────────────────────────────────────────────────────────┘
```

- **Ask:** a question box with suggested questions. The answer card has citation chips. Clicking a chip (or the first answer by default) opens the transcript at that visit and highlights and scrolls to the cited lines. "Not found" is a distinct, calm state, not an error.
- **Draft note:** choose a visit or paste a transcript, then generate. SOAP sections carry a prominent DRAFT badge. Hovering or clicking a statement highlights its source lines. Unsupported statements are marked. **Edit** switches to a shadcn-registry Markdown editor (Plate, `platejs` with its markdown plugin; the builder confirms the current install path). The editor is seeded with the note as Markdown, with line citations kept as inline markers such as `[V4 L13–14]`. The edited note stays labelled DRAFT. Copy/export as Markdown.
- **Eval:** the headline score, a breakdown into four metrics, and a per-question table (pass/fail, expected vs. got, citations). A "Run evaluation" button shows streamed progress.
- **Visual direction** is set with the impeccable skill during the build: clinical-calm, high legibility, restrained colour, a light theme first. The "synthetic" marker is always visible but understated.

### Repo layout and commands

```
backend/   FastAPI app (uv-managed), app/{api,ai,retrieval,notes,eval,config}.py…
frontend/  Vite + React + TS + Tailwind + shadcn
data/      synthetic patient + visits
eval/      questions.json, results/
docs/      architecture diagram, this spec
```

- `backend`: `uv sync`, `uv run uvicorn app.main:app --reload`, `uv run python -m app.eval`, `uv run ruff check .`, `uv run mypy app`
- `frontend`: `npm install`, `npm run dev`, `npm run lint`, `npm run typecheck`, `npm run gen:api`
- Root: `npm run dev` starts both (`concurrently`).
- `.env.example` documents `CF_ACCOUNT_ID` and `CF_API_TOKEN`.

### README

Covers: what it does, the architecture diagram, the eval score table, how to run it, the design decisions (why hybrid retrieval, why the not-found gate, why deterministic scoring), and limitations, including the single out-of-scope line. It never uses the word "demo".

## Calls made by the designer (open to change)

- Draft notes cite source lines per statement. This goes beyond the brief, which asked for citations on Q&A only.
- The eval uses deterministic string and visit checks rather than an LLM judge, so the score is reproducible.
- The rerank threshold is calibrated on the eval set itself. With 20 items this is a known limitation and the README says so.
- Q&A answers are not streamed (they arrive whole, with citations). Eval progress is streamed.
- The synthetic transcripts are written during the build and committed. They are not generated at runtime.
- Light theme only for the first version.

## Left to the builder

- Exact prompt wording, the chunk window size within 3–4 turns, and the RRF constant.
- The final Workers AI model IDs, after checking the catalog.
- Visual details, decided through the impeccable skill.
