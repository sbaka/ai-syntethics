# Clinical Notes Assistant

A local assistant that answers questions about a patient's past visits and drafts SOAP notes from visit transcripts. Every answer and every note statement points back to the exact transcript lines it came from. When the record has no answer, it says "Not found in the record" instead of guessing.

> **SYNTHETIC DATA.** All patients, visits and transcripts are made up. Use synthetic data when trying the app.

![Ask view: the answer to "Why was lisinopril stopped?" with its cited transcript line lit](docs/screenshots/ask.png)

## What it does

- **Cited Q&A over the record.** Ask "Why was lisinopril stopped?" and get a short answer, the visit it came from, and the cited lines highlighted in the transcript.
- **Explicit "not found".** If nothing in the record supports an answer, the app returns "Not found in the record". This is a measured outcome, not an error.
- **Draft SOAP notes.** Pick a visit (or paste a transcript) and get a Subjective / Objective / Assessment / Plan note. Each statement carries its source lines; hover one to light them in the transcript. Statements with no support are flagged "No source line". Notes are labelled **DRAFT: needs clinician review**, can be edited, and export as Markdown.
- **A fixed evaluation.** Twenty questions with known answers, run from one command or from the Evaluation tab. The score is recorded in the repo.

| Draft note | Evaluation |
| --- | --- |
| ![Draft note view with a plan statement hovered and its source lines highlighted](docs/screenshots/draft-note.png) | ![Evaluation view showing 17 of 20 questions correct and the three accuracy metrics](docs/screenshots/evaluation.png) |

## Evaluation

The results below are from the 5 December 2026 run. The 20 questions in [`eval/questions.json`](eval/questions.json) cover 16 questions the record can answer and 4 it cannot. An item counts as correct only when both the answer and the citation are right. Scoring is deterministic string matching, with no model acting as judge.

| Metric | Score | Detail |
| --- | --- | --- |
| **Overall** | **0.85** | 17 of 20 items correct |
| Answer accuracy | 0.8125 | 13 of 16 in-record questions answered correctly |
| Citation accuracy | 0.875 | 14 of 16 in-record questions cite a line from the right visit |
| Not-found accuracy | 1.00 | 4 of 4 unanswerable questions declined |

| Setting | Value |
| --- | --- |
| Answer generation | `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (temperature 0) |
| Embeddings | `@cf/baai/bge-m3` |
| Reranking | `@cf/baai/bge-reranker-base` |
| Not-found threshold | `0.0014` (raw reranker score) |

The full per-item results are in [`eval/results/latest.json`](eval/results/latest.json). See [Limitations](#limitations) before reading much into these numbers.

## How it works

![Architecture: browser, Vite proxy, FastAPI, the record, hybrid index, Q&A, draft notes and eval runner, and Cloudflare Workers AI](docs/architecture.svg)

1. **Records.** The six visits for the fixed evaluation patient live in [`data/`](data). The patient directory also includes three [synthetic demo records](frontend/src/lib/demo-patients.ts) for exploring the workflow. Every transcript line has a stable number, so a citation like "visit 5, lines 15 to 17" always means the same text.
2. **Retrieval.** Each visit is cut into overlapping four-line windows that keep their visit and line range. A question is searched two ways, with BM25 (exact words such as drug names) and with `bge-m3` embeddings (paraphrases such as "Glucophage" for metformin). The two rankings are merged with reciprocal rank fusion, and the top 20 candidates are reranked by `bge-reranker-base`. The best six go forward.
3. **The not-found gate.** If the top reranker score is below the threshold, the app answers "Not found in the record" without calling the language model. Otherwise the model sees only the retrieved lines and may also abstain.
4. **Citation validation.** The model returns the line ranges it used. The server keeps a citation only if every cited line was among the lines the model was shown, and it fills in the quoted text from the record itself, never from the model's output. If no valid citation survives, the answer becomes "not found".
5. **Cited drafts.** The note pipeline works the same way: each statement the model writes must cite lines from the transcript it was given. A statement that cites nothing valid is shown as unsupported.
6. **Evaluation.** The runner asks the 20 questions through the same code path as the UI, scores each item, and writes `eval/results/latest.json`. `--calibrate` runs retrieval only and picks the threshold.

All model calls go through one client, [`backend/app/ai/cloudflare.py`](backend/app/ai/cloudflare.py), to the Cloudflare Workers AI REST API. Structured (JSON) replies are requested with a schema and retried once if they fail to parse.

## Run it locally

Prerequisites:

- [uv](https://docs.astral.sh/uv/) (it installs the right Python)
- Node.js 20 or newer
- A Cloudflare account ID and an API token with the Workers AI permissions (Read and Edit)

PowerShell:

```powershell
Copy-Item .env.example .env        # then fill in CF_ACCOUNT_ID and CF_API_TOKEN
npm install                        # root tooling (concurrently, openapi-typescript)
npm --prefix frontend install      # frontend dependencies
uv --directory backend sync        # backend dependencies
npm run dev                        # API on :8000, web on :5173
```

On bash, use `cp .env.example .env` for the first line. Then open <http://localhost:5173>.

Open **Samira Chen** to compare ferritin results across visits, **Jordan Ellis** to trace ankle recovery, or **Mateo Laurent** to review a headache diary. Each record has suggested questions and visits you can select in **Draft note**. Mateo's **Check for MRI** question exercises the missing-information path.

On startup the backend embeds the transcript windows (a few calls to Workers AI) and caches the vectors under `backend/.cache/`, so later starts are fast. Without credentials the app still loads, and the AI routes return a clear 503.

Run the evaluation:

```powershell
uv --directory backend run python -m app.eval              # run all 20 questions, write eval/results/latest.json
uv --directory backend run python -m app.eval --calibrate  # retrieval only: choose the not-found threshold
```

Runs are not bit-for-bit identical, so a rerun can differ slightly from the table above (see Limitations).

## Design decisions

- **Hybrid retrieval.** Transcripts mix exact terms (doses, drug names) with loose speech. BM25 catches the first and embeddings catch the second, for example a question about "Glucophage" when the record says metformin. Rank fusion combines them without tuning score scales, and a cross-encoder reranker then orders the survivors by actual relevance to the question.
- **A not-found gate on the reranker score.** Asking a language model to "say you don't know" is unreliable on its own. A numeric gate before generation makes the decision explicit and measurable, and it saves a model call for questions the record clearly cannot answer. The model can still abstain afterwards.
- **Server-side citation validation.** A model can cite lines it never saw, or paraphrase a quote. The server checks every cited range against what the model was shown and quotes the record directly, so a highlighted line is always real text from the right visit.
- **Deterministic scoring, no LLM judge.** The expected answer is a short set of required terms and the expected visits are listed, so scoring is string and ID matching. It is cheap, repeatable and easy to audit, at the cost of being strict about phrasing.
- **One AI client.** Every call to Cloudflare goes through one module. Model IDs are pinned in one config file, temperature is 0, and logs record model, latency and status only, never transcript text.
- **Provenance in the UI.** The same highlighting component serves answers and note statements, so the check a clinician needs to make (does this line say what the app claims?) is always one hover or click away.

## Limitations

- **The evaluation is small.** Twenty questions over one record. A single item moves the overall score by 5 points, so treat the numbers as a smoke test, not a benchmark.
- **The threshold was calibrated on the same 20 questions it is scored on.** The not-found score of 1.00 is therefore optimistic; on new questions it would likely be lower.
- **Synthetic records.** The fixed evaluation uses one patient's six visits. The additional demo records cover three more histories with shorter transcripts.
- **Run-to-run variance.** The overall score has been identical across runs, but citation accuracy has varied between 0.8125 and 0.875 because the citation for one item changes from run to run.
- **Three misses** in the latest run:
  - `q01`, the last diabetes medication change: the assistant returned “Not found in the record.”
  - `q04`, the allergy question: the assistant also returned “Not found in the record.”
  - `q05`, the Glucophage question: the answer reported a formulation switch and missed the increase to 1000 mg.
- **Not a clinical tool.** Notes are drafts for a clinician to review. The model can be wrong, and the citations show where to check, not that a statement is correct.

Not covered: access controls, audit logs, HIPAA compliance, review by a real physician.

## Project layout

```
backend/    FastAPI app (retrieval, Q&A, notes, evaluation) managed with uv
frontend/   React, TypeScript, Vite, Tailwind v4 and shadcn/ui
data/       the synthetic patient and visit transcripts
eval/       the 20 questions and the recorded results
docs/       architecture diagram and screenshots
```
