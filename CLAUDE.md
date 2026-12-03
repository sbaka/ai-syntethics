# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Status

The repository has no code yet. Once a build, lint and test setup exists, add its commands here, including how to run a single test. Planned language: Python.

## What this project is

A clinical notes assistant that runs on **synthetic** patient data. It has three parts:

1. **Transcript → draft note.** It turns a visit transcript into a structured SOAP note. Every generated note is labelled **DRAFT, needs clinician review**.
2. **Cited Q&A over the record (RAG).** It answers questions about a patient's past visits, such as "when did we last change this medication?". Each answer gives the source visit and highlights the transcript line(s) it came from. If the record doesn't contain the answer, it returns **"not found"** and does not guess.
3. **Evaluation set.** About 20 questions with known answers. 3–4 of them are deliberately not in the record, to test the "not found" path. The eval runs from one command and records the score. That score is the headline result, so keep it reproducible and publish it in the README.

## Data

- One fictional patient with 5–6 visit transcripts. All data is made up. The UI and README must say **"synthetic"** wherever patient data appears.
- Never add real patient data or anything that looks like real PHI.

## Required framing (UI, README, docs)

- Out of scope, stated in a single line: access controls, audit logs, HIPAA compliance, and review by a real physician. Do not build these. Say once that they are not covered.
- **Never write "HIPAA compliant"** or anything that suggests it (e.g. "HIPAA-ready", "secure for PHI").
- Present the project as a standalone public repo. Don't mention where the brief came from or call it a demo or practice project. Keep the synthetic-data notice, the DRAFT label and the out-of-scope line, because they are honest limits and must stay.

## Design rules that span components

- Retrieval works on chunks that can be traced back to their source. Every chunk keeps its visit ID/date and line range, so any answer can cite and highlight its exact source lines.
- The "not found" decision is explicit (e.g. a retrieval score threshold and/or a model abstention check). The eval measures it alongside answer accuracy.
- The eval scores both parts: whether the answer is correct, and whether the cited source is correct.
