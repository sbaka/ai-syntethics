# Product

<!-- impeccable:product-schema 1 -->

> Recorded without a live interview: every fact below comes from the approved spec
> (`docs/superpowers/specs/2026-12-03-clinical-notes-assistant-design.md`), `CLAUDE.md`, and the
> Task 7 design brief. Nothing here was invented beyond them; items marked *(inferred)* are
> readings of those sources rather than quoted decisions.

## Platform

web

## Users

One clinician, working alone at a desktop, reviewing a single patient's record before or after a
visit. The jobs: ask a question about past visits and trust the answer because its source lines are
shown; turn a visit transcript into a draft SOAP note to review and edit; check how often the
assistant gets this right. *(inferred: desktop, long sessions, reading-heavy.)*

## Product Purpose

A local app that answers questions over a patient's visit transcripts and drafts SOAP notes, where
every claim points back to the exact transcript lines it came from. When the record has no answer it
says "Not found in the record" instead of guessing. A fixed 20-question evaluation measures how often
it gets this right; that score is the project's headline result.

## Positioning

Provenance is the product: an answer is only as good as the transcript lines it lights up. The
"not found" path is a first-class, measured outcome, not an error.

## Operating Context

- Runs locally (`npm run dev`), FastAPI backend on :8000, Vite frontend on :5173.
- One synthetic patient, six synthetic visit transcripts with stable line numbers.
- Workspace layout from the spec: left rail (patient summary, visits), centre (Ask | Draft note |
  Eval), right (transcript with cited lines highlighted), footer with the honest-limits line.

## Capabilities and Constraints

- Cited Q&A (`POST /api/ask`), draft SOAP notes with per-statement source lines (`POST /api/notes`),
  eval results and a streamed eval run (`/api/eval/*`).
- AI routes return 503 with a clear message when Cloudflare credentials are missing.
- Light theme only for the first version.
- Stack: React + TypeScript, Vite, Tailwind v4, shadcn/ui (Radix).

## Brand Commitments

- "SYNTHETIC DATA" appears wherever patient data shows; always visible, understated.
- Notes are labelled "DRAFT: needs clinician review"; prominent, not alarming.
- Not-found string, exactly: "Not found in the record".
- Out-of-scope line, verbatim: "Not covered: access controls, audit logs, HIPAA compliance, review by
  a real physician."
- Never "HIPAA compliant" or variants. Never call the project a demo or a practice project.
- No purple gradients, glassmorphism or emoji (from the design brief).

## Evidence on Hand

- `data/patient.json`, `data/visits/visit-01.json` … `visit-06.json` (synthetic).
- `eval/questions.json`, `eval/results/latest.json` once a run exists.
- No testimonials, customers or clinical validation exist; none may be implied.

## Product Principles

1. Every claim shows its source. A claim without a source is marked, never hidden.
2. "Not found" is a calm, correct answer.
3. Honest limits stay visible: synthetic data, draft status, what is not covered.
4. The interface disappears into the reading: the transcript and the answer are the content.

## Accessibility & Inclusion

*(inferred)* WCAG 2.2 AA contrast for all text and for the citation highlight against the
transcript; highlight never relies on colour alone; reduced-motion respected.
