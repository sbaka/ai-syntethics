# CLAUDE.md

Guidance for working in this repository.

## Commands

Run from the repo root (PowerShell; on bash, `cp` replaces `Copy-Item`).

```powershell
# One-time setup
Copy-Item .env.example .env          # then fill in CF_ACCOUNT_ID and CF_API_TOKEN
npm install; npm --prefix frontend install
uv --directory backend sync

# Run (API :8000 + web :5173)
npm run dev
uv --directory backend run uvicorn app.main:app --reload   # backend only
npm --prefix frontend run dev                              # frontend only

# Evaluation (needs credentials; writes eval/results/latest.json)
uv --directory backend run python -m app.eval
uv --directory backend run python -m app.eval --calibrate  # retrieval only; rewrites not_found_threshold in config.py

# Regenerate frontend API types (backend must be running)
npm run gen:api

# Lint and typecheck
uv --directory backend run ruff check .
uv --directory backend run mypy app
npm --prefix frontend run lint
npm --prefix frontend run typecheck
npm --prefix frontend run build
```

There are no unit tests by design. The 20-question eval is the project's measurement.

## What this project is

A clinical notes assistant that runs on **synthetic** patient data. It has three parts:

1. **Transcript → draft note.** It turns a visit transcript into a structured SOAP note. Every generated note is labelled **DRAFT, needs clinician review**.
2. **Cited Q&A over the record (RAG).** It answers questions about a patient's past visits, such as "when did we last change this medication?". Each answer gives the source visit and highlights the transcript line(s) it came from. If the record doesn't contain the answer, it returns **"not found"** and does not guess.
3. **Evaluation set.** About 20 questions with known answers. 3–4 of them are deliberately not in the record, to test the "not found" path. The eval runs from one command and records the score. That score is the headline result, so keep it reproducible and keep the README table in sync with `eval/results/latest.json`.

## Data

- One fictional patient with 5–6 visit transcripts. All data is made up. The UI and README must say **"synthetic"** wherever patient data appears.
- Never add real patient data or anything that looks like real PHI.

## Required framing (UI, README, docs)

- Keep the **"SYNTHETIC DATA"** notice wherever patient data appears, and the **"DRAFT: needs clinician review"** label on every generated note.
- Out of scope, stated in one line, verbatim: "Not covered: access controls, audit logs, HIPAA compliance, review by a real physician." Do not build these.
- **Never write "HIPAA compliant"** or anything that suggests it (e.g. "HIPAA-ready", "secure for PHI").
- The not-found string is exactly "Not found in the record".
- All AI calls go through `backend/app/ai/cloudflare.py`. Secrets come from `.env` only. Never log transcript text.

## Design rules that span components

- Retrieval works on chunks that can be traced back to their source. Every chunk keeps its visit ID/date and line range, so any answer can cite and highlight its exact source lines.
- The "not found" decision is explicit (e.g. a retrieval score threshold and/or a model abstention check). The eval measures it alongside answer accuracy.
- The eval scores both parts: whether the answer is correct, and whether the cited source is correct.
