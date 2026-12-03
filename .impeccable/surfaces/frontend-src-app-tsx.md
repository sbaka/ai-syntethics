---
version: 1
slug: "frontend-src-app-tsx"
primary_target: "frontend/src/App.tsx"
related_targets: []
---

# Surface: clinical workspace (frontend/src/App.tsx)

Mode: Operate. Audience: one clinician at a desk in a daylit clinic office, reading for long stretches. Task: ask, verify against cited transcript lines, draft and review notes, check the eval. Scope of Task 7: tokens, DESIGN.md and a placeholder that proves them; the screens come in later tasks.

## Direction contract

THESIS: Hospital wayfinding for a record. The answer is a sign; its citations are room plaques; the transcript is the corridor, and the cited lines are "you are here". Refuses the white-card SaaS dashboard with a blue primary.

OWN-WORLD: Signage teal-ink panel for the left rail (white type), cool paper-white work panes, blue-black ink. One wayfinding yellow, reserved only for citations. Atkinson Hyperlegible Next for everything; Atkinson Hyperlegible Mono for line numbers, visit/line tags and IDs. Small-radius plaques, hairline seams, no pane shadows.

STORY: The clinician asks, reads a plain answer, sees plaque-style citation tags, and trusts it because the transcript shows the exact lines lit. "Not found in the record" is a calm, hollow marker, not an error.

FIRST VIEWPORT: Teal rail left (patient, SYNTHETIC DATA tag, visits list); centre tabs Ask | Draft note | Eval with the question input on top; transcript right with a mono line-number column; honest-limits footer strip across the bottom. Primary action: Ask.

FORM: Hospital wayfinding identity, grounded candidate 7 of 7 (assigned). seed:d4e7d8f5e40882ff. Signature move: the cited line numbers turn into lit yellow plaques, and the line text takes a yellow wash that draws top-down in 240 ms, then settles.
Raises: from terminal-yellow-wayfinding, yellow reserved for wayfinding (citations) and nothing else. From split-flap-concourse, fixed cells: the line-number and tag columns are fixed-width tabular cells, so highlighting never shifts layout. From dark-first-developer-console, panes divide with hairline seams, not shadows. From cassette-j-card, dates, times and line numbers are right-aligned tabular figures.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
