---
name: Clinical Notes Assistant
description: Hospital wayfinding for a record. Every answer is a sign, and its citations light up the transcript lines it came from.
colors:
  cool-paper: "oklch(0.985 0.004 220)"
  blue-black-ink: "oklch(0.24 0.025 235)"
  card-white: "oklch(1 0 0)"
  muted-paper: "oklch(0.958 0.007 220)"
  muted-ink: "oklch(0.47 0.02 232)"
  hairline: "oklch(0.905 0.008 222)"
  control-edge: "oklch(0.64 0.02 222)"
  signage-teal: "oklch(0.42 0.075 212)"
  signage-teal-deep: "oklch(0.36 0.064 212)"
  teal-tint: "oklch(0.948 0.016 208)"
  teal-tint-ink: "oklch(0.33 0.06 214)"
  focus-teal: "oklch(0.55 0.085 212)"
  panel-teal: "oklch(0.31 0.05 216)"
  panel-raised: "oklch(0.37 0.055 216)"
  panel-seam: "oklch(0.4 0.045 216)"
  panel-ink: "oklch(0.975 0.008 210)"
  panel-ink-muted: "oklch(0.82 0.025 212)"
  wayfinding-yellow: "oklch(0.87 0.15 93)"
  wayfinding-ink: "oklch(0.27 0.045 75)"
  cite-wash: "oklch(0.945 0.075 95)"
  cite-wash-strong: "oklch(0.92 0.11 95)"
  cite-edge: "oklch(0.78 0.13 88)"
  cite-mark: "oklch(0.66 0.13 80)"
  draft-field: "oklch(0.94 0.018 212)"
  pass-green: "oklch(0.48 0.11 158)"
  pass-wash: "oklch(0.955 0.035 158)"
  fail-brick: "oklch(0.52 0.17 28)"
  fail-wash: "oklch(0.958 0.025 28)"
  unsupported-clay: "oklch(0.5 0.12 45)"
  unsupported-wash: "oklch(0.962 0.022 50)"
typography:
  heading-1:
    fontFamily: "Atkinson Hyperlegible Next Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.625rem"
    fontWeight: 700
    lineHeight: "2rem"
    letterSpacing: "-0.025em"
  heading-2:
    fontFamily: "Atkinson Hyperlegible Next Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: "1.6rem"
  reading:
    fontFamily: "Atkinson Hyperlegible Next Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: "1.6rem"
  ui:
    fontFamily: "Atkinson Hyperlegible Next Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: "1.35rem"
  small:
    fontFamily: "Atkinson Hyperlegible Next Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: "1.1rem"
  label:
    fontFamily: "Atkinson Hyperlegible Next Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 600
    lineHeight: "1rem"
    letterSpacing: "0.08em"
  data:
    fontFamily: "Atkinson Hyperlegible Mono Variable, ui-monospace, Cascadia Mono, monospace"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: "1.1rem"
rounded:
  xs: "3px"
  sm: "4px"
  md: "5px"
  lg: "6px"
  xl: "8px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "40px"
components:
  button-primary:
    backgroundColor: "{colors.signage-teal}"
    textColor: "{colors.cool-paper}"
    rounded: "{rounded.md}"
    padding: "0 10px"
    height: "32px"
    typography: "{typography.ui}"
  button-primary-hover:
    backgroundColor: "{colors.signage-teal-deep}"
  button-outline:
    backgroundColor: "{colors.cool-paper}"
    textColor: "{colors.blue-black-ink}"
    rounded: "{rounded.md}"
    height: "32px"
  citation-tag:
    backgroundColor: "{colors.cite-wash}"
    textColor: "{colors.wayfinding-ink}"
    rounded: "{rounded.xs}"
    typography: "{typography.data}"
    height: "20px"
  citation-tag-hover:
    backgroundColor: "{colors.wayfinding-yellow}"
  draft-plaque:
    backgroundColor: "{colors.panel-teal}"
    textColor: "{colors.panel-ink}"
    rounded: "{rounded.xs}"
    typography: "{typography.label}"
    height: "24px"
  draft-field:
    backgroundColor: "{colors.draft-field}"
    textColor: "{colors.panel-teal}"
    height: "24px"
  synthetic-tag:
    textColor: "{colors.muted-ink}"
    rounded: "{rounded.xs}"
    typography: "{typography.label}"
    height: "20px"
  rail:
    backgroundColor: "{colors.panel-teal}"
    textColor: "{colors.panel-ink}"
    width: "240px"
  rail-item-selected:
    backgroundColor: "{colors.cool-paper}"
    textColor: "{colors.panel-teal}"
    rounded: "{rounded.sm}"
  transcript-line-number:
    textColor: "{colors.muted-ink}"
    typography: "{typography.data}"
    width: "44px"
  transcript-line-number-cited:
    backgroundColor: "{colors.wayfinding-yellow}"
    textColor: "{colors.wayfinding-ink}"
    rounded: "{rounded.xs}"
  transcript-margin-mark:
    backgroundColor: "{colors.cite-mark}"
    width: "3px"
---

# Design System: Clinical Notes Assistant

## Overview

**Creative North Star: "Hospital wayfinding for a record"**

A hospital's sign system is the most trusted graphic language a clinician walks through every day:
calm panels, one legible humanist face, numbers on plaques, and a single "you are here" marker
that tells you exactly where you stand. This workspace borrows that grammar and nothing more. The
answer is a sign. Its citations are room plaques. The transcript is the corridor, and the cited
lines are "you are here": their line numbers turn into lit yellow plaques and the line text takes
a yellow wash.

The world lends four things only: type (Atkinson Hyperlegible, designed for low-vision legibility),
palette (signage teal panel, cool paper, one reserved yellow), density (a fixed rem scale and
tabular figures), and the signature move (the cited lines lighting up). Navigation, tabs, inputs
and tables stay standard shadcn/Radix controls. This is a working tool, not a sign costume.

The theme is light because the scene is a daylit clinic office and long reading sessions. Honest
limits stay on screen: SYNTHETIC DATA is always visible but quiet, and DRAFT is a solid plaque
that reads as status, not alarm.

**Key Characteristics:**
- Signage-teal rail on the left; cool paper work panes; hairline seams between panes, no pane shadows.
- One reserved accent: wayfinding yellow means "this is the source", and nothing else.
- Atkinson Hyperlegible Next for all text; Atkinson Hyperlegible Mono for line numbers, visit/line tags, dates and IDs.
- Small, plaque-like radii (3–8px).
- Motion is one authored moment (the citation arrival); everything else is short state feedback.

## Colors

The strategy is **restrained with a committed shell**: the rail carries the signage teal at full
strength, the work panes stay cool and quiet, and colour elsewhere only does jobs: action,
selection, the citation, and pass/fail state. All values are OKLCH in `frontend/src/index.css`.
Every text pair is AA or better (most are AAA). Measured: ink on paper 15.7:1, muted ink on paper
6.5:1, citation ink on yellow 10.2:1, ink on the resting wash 14.0:1, ink on the strong wash 13.0:1,
rail muted text 7.5:1, control edge 3.2:1, cite mark on card white 3.2:1.

### Primary
- **Signage Teal** (`oklch(0.42 0.075 212)`, ≈ #005765): primary buttons, links, active tab
  indicator, data series 1. Hover darkens to Signage Teal Deep. Focus rings use **Focus Teal**
  (`oklch(0.55 0.085 212)`, 4.5:1 on paper).
- **Panel Teal** (`oklch(0.31 0.05 216)`, ≈ #083640): the rail, and the DRAFT plaque. Text on it is
  Panel Ink; secondary text is Panel Ink Muted, a tint of the teal, never grey.

### Secondary
- **Wayfinding Yellow** (`oklch(0.87 0.15 93)`, ≈ #f6d14f): lit line-number plaques. Its washes:
  **Cite Wash** (`oklch(0.945 0.075 95)`) for cited line text at rest and citation tags,
  **Cite Wash Strong** (`oklch(0.92 0.11 95)`) only during the arrival animation, and **Cite Edge**
  (`oklch(0.78 0.13 88)`) for tag borders. Text on any of them is **Wayfinding Ink**
  (`oklch(0.27 0.045 75)`) or the normal ink.
- **Cite Mark** (`oklch(0.66 0.13 80)`, a deep ochre in the same family): the 3px margin mark
  beside cited transcript rows. A wash light enough to read text on can't reach 3:1 against white
  (the resting wash is 1.17:1), so the mark carries the non-text contrast (3.2:1 on Card White) and
  the highlight still reads on a bright monitor.

### Tertiary
State colours, used only where they carry meaning:
- **Pass Green** `oklch(0.48 0.11 158)` on **Pass Wash** `oklch(0.955 0.035 158)` (eval pass).
- **Fail Brick** `oklch(0.52 0.17 28)` on **Fail Wash** `oklch(0.958 0.025 28)` (eval fail, errors, destructive).
- **Unsupported Clay** `oklch(0.5 0.12 45)` on **Unsupported Wash** `oklch(0.962 0.022 50)`: a note
  statement with no valid source line (the row's wash, a clay "No source line" plaque with a
  crossed-circle icon, and clay counts in the section header).

### Neutral
- **Cool Paper** `oklch(0.985 0.004 220)`: app background. **Card White** `oklch(1 0 0)`: the
  transcript pane, answer cards and popovers.
- **Blue-black Ink** `oklch(0.24 0.025 235)`: all body text. **Muted Ink** `oklch(0.47 0.02 232)`:
  secondary text, line numbers at rest, the SYNTHETIC DATA tag.
- **Muted Paper** `oklch(0.958 0.007 220)`: hover and skeleton fills. **Teal Tint**
  `oklch(0.948 0.016 208)`: secondary buttons and the selected-row tint.
- **Hairline** `oklch(0.905 0.008 222)`: every border and pane seam. **Control Edge**
  `oklch(0.64 0.02 222)`: input borders only (3.2:1, the non-text minimum).

### Named Rules
**The One Marker Rule.** Wayfinding yellow means "this is the source". It is used for cited line
numbers, cited line washes and citation tags, and for nothing else: not warnings, not focus, not
"new", not hover on unrelated things. If something else needs attention, it uses a state colour.

**The Calm Draft Rule.** DRAFT is prominent through fill, weight and placement (a solid panel-teal
plaque, always the first thing in the note header), never through warning hues. No red, amber or
yellow on draft status.

**The Calm Not-Found Rule.** "Not found in the record" is a correct answer. It renders as a neutral
answer card with a hollow marker and muted ink, never with error colours or icons.

## Typography

**UI and reading:** Atkinson Hyperlegible Next Variable (`@fontsource-variable/atkinson-hyperlegible-next`).
**Data:** Atkinson Hyperlegible Mono Variable (`@fontsource-variable/atkinson-hyperlegible-mono`).

One family carries headings, body, labels and buttons. Its letterforms are built to be
unmistakable (I/l/1, O/0), which suits drug names, doses and line numbers; the zero is slashed by
design. Mono is for data only: line numbers, `V3 · L11` tags, dates, visit IDs and eval scores. It
always uses tabular figures, so columns never jitter.

### Hierarchy
Fixed rem scale, ratio of about 1.125, no fluid type. Tailwind utilities in brackets.
- **Heading 1** (`text-2xl`, 1.625rem / 2rem, bold, -0.025em): one per view.
- **Heading 2** (`text-lg`, 1.125rem / 1.6rem, semibold): the question, section titles.
- **Heading 3** (`text-sm` semibold): pane headers, group titles.
- **Reading** (`text-reading`, 0.9375rem / 1.6rem): transcript lines, answers, note statements. Max 75ch (`max-w-prose`).
- **UI** (`text-sm`, 0.875rem / 1.35rem): the body default; controls, lists, tables.
- **Small** (`text-xs`, 0.75rem): metadata, footer.
- **Label** (`text-label`, 0.6875rem, uppercase, +0.08em, semibold): plaques only (DRAFT, SYNTHETIC DATA).

### Named Rules
**The Plaque Caps Rule.** Uppercase tracked text appears only inside plaques (DRAFT, SYNTHETIC
DATA). It is never a kicker or eyebrow above a heading.

## Layout

The workspace: **rail | centre | transcript**, then a footer strip.
- Rail: 240px (`w-60`), Panel Teal, full height. Product name, then the patient summary (SYNTHETIC
  DATA tag, name, born/sex/ID, problems), then the visits list, newest first.
- Pane headers share one 56px band (`h-14`) with a Hairline bottom seam: the rail's product name,
  the centre tab bar and the transcript header line up across the screen.
- Centre and transcript panes: shadcn `ResizablePanelGroup`, divided by a 1px Hairline seam
  (the handle), not by gaps or shadows. The transcript pane is Card White, the centre is Cool Paper.
  Defaults: centre 56%, transcript 44%; minimums 380px and 340px.
- Footer: one line, `text-xs`, Hairline top border: SYNTHETIC DATA tag · "Drafts require clinician
  review" · the verbatim out-of-scope line.
- Spacing: Tailwind's 4px grid. Groups use 8px (`gap-2`); stacked blocks use 16–24px (`gap-4`–`gap-6`);
  pane padding is 24–40px (`px-6`–`px-10`). Leave more space above a heading than below it.
- Transcript rows are a fixed two-column grid: `grid-cols-[2.75rem_1fr]`. The number column is
  right-aligned tabular mono, and highlighting never changes its width (**The Fixed Cell Rule**).
- Desktop first (the use scene is a desk). Below 1024px the transcript pane stacks under the centre
  (the panel group turns vertical); the rail stays.
- Loading: `Skeleton` blocks shaped like the content (rail rows on Panel Raised, transcript lines
  with a number cell). Backend down: a calm block with an unplug icon, "Can't reach the backend",
  the start command and an outline Retry button, in the rail; the transcript pane says
  "Transcripts appear here once the record loads." No red: an offline local server is not a fault in
  the record.

## Elevation & Depth

Flat. Panes are separated by hairline seams and by tone (Panel Teal, Cool Paper, Card White), not
by shadow. Only floating layers that genuinely sit above the page (popover, tooltip, toast,
dropdown) get one soft shadow, the shadcn default with an offset and a blur. Cards inside panes use
a 1px Hairline border and no shadow, and are never nested.

## Shapes

`--radius` is 0.375rem (6px); the scale is xs 3px, sm 4px, md 5px, lg 6px, xl 8px. Plaques (badges,
citation tags, line-number plaques, DRAFT) use xs; buttons and inputs md; cards and panes lg. Never
pills: shadcn's default `rounded-full` badge is replaced by the plaque radius.

## Components

All primitives are shadcn/ui (`radix-nova` style, Radix base) in `frontend/src/components/ui/`,
restyled only through tokens. Product-specific variants live on the primitives, not in one-off classes.

### Buttons
`<Button>` variants: `default` (Signage Teal, the one primary action per view: Ask, Generate,
Run evaluation), `outline` (secondary actions: Edit, Copy as Markdown), `ghost` (tertiary, toolbar),
`destructive`, `link`. Height 32px (`default`), 28px (`sm`). Hover darkens the fill by 14% in OKLCH.
Disabled is 50% opacity. While a request runs, keep the label and add a spinner (`Loader2Icon
animate-spin`), and use `disabled`.

### Chips
`<Badge>` variants:
- `cite`: the citation tag, `V4 · L13–14`, mono. Render it `asChild` around a `<button>` so it's
  focusable; hover fills it with Wayfinding Yellow. Clicking opens the transcript at that visit and
  plays the arrival.
- `draft`: the DRAFT plaque. Always paired with a Draft Field segment reading "needs clinician
  review": use `DraftPlaque` from `frontend/src/components/notes/NoteView.tsx` (screen readers hear
  "Draft: needs clinician review").
- `synthetic`: dashed hairline border, mono label caps, Muted Ink. Always on screen (rail, footer,
  and any pane that shows patient data).
- `success` / `fail`: eval pass/fail.
- `outline`, `secondary`: neutral metadata such as visit type.

### Cards / Containers
shadcn `Card` for the answer, the not-found state and each SOAP section. 1px Hairline border, lg
radius, Card White, no shadow. Never nest cards.

### Inputs / Fields
shadcn `Input` / `Textarea`: Control Edge border (3.2:1), md radius, Focus Teal ring on
`:focus-visible`. Placeholder uses Muted Ink.

### Navigation
Rail: the visits list. The selected visit is a Cool Paper plaque on the teal panel, with Panel Teal
text; the others are Panel Ink Muted, and hover is Panel Raised. Centre: shadcn `Tabs` for Ask |
Draft note | Evaluation (the line variant: a Signage Teal underline marks the active tab).

### Cited transcript line (signature component)
Built as `TranscriptView` in `frontend/src/components/workspace/TranscriptPane.tsx`; reuse it rather
than re-creating the markup. A `.cite-row` with `data-cited`, holding a `.cite-number` cell and a
`.cite-text` cell (all three classes are defined in `index.css`):
```tsx
<li data-cited="arriving" style={{ "--cite-index": i }} className="cite-row grid grid-cols-[2.75rem_1fr] items-baseline gap-x-2">
  <span className="cite-number justify-self-end px-1.5 py-0.5">{line}</span>
  <p className="cite-text text-reading rounded-xs px-2 py-1">…</p>
</li>
```
- **Margin mark:** `.cite-row::before` is a square 3px Cite Mark bar at the row's leading edge,
  in the gutter beside the number column. Rows have no vertical gap, so adjacent cited lines form
  one continuous mark. It sits on a square row, not on a rounded box, and it never appears without
  the plaque and wash.
- `data-cited="lit"`: highlighted, static (reduced motion, hover previews).
- `data-cited="arriving"`: the arrival. The line-number plaque fills yellow (120ms). The margin
  mark grows top-down and the wash draws top-down at Cite Wash Strong (240ms, ease-out-quart),
  staggered 40ms per line via `--cite-index`, then the wash settles to Cite Wash over 1200ms. To
  replay it, remount the rows (change a `key`).
- Clearing: removing `data-cited` from a row that stays mounted fades the wash and retracts the
  mark (200ms).
- Order of events when a citation is opened: select the visit, scroll the cited range to the
  centre of the pane (smooth unless reduced motion; a range taller than the pane aligns its first
  line near the top; a range already near the middle doesn't scroll), wait for `scrollend`, then
  set `arriving`.
- `prefers-reduced-motion`: no draw and no settle; the lines are simply lit.
- Colour is never the only signal: the line-number plaque also turns bold, and screen readers get
  `aria-current="location"` on the first cited line (set this in the transcript view).

### Ask view
Built in `frontend/src/components/ask/` (`AskView`, `AnswerCard`, `CitationChip`, `RetrievalPanel`).
- Order down the centre pane: Heading 1 "Ask about the record" and one line of intro, then the
  question form (visible "Question" label, `Textarea` in Card White with the Control Edge border,
  a hint "Enter to ask · Shift+Enter for a new line", and the primary Ask button on the right),
  then the result: the question as a Heading 3 at the `text-lg` step, and one result card.
- Empty: "Try a question from the record" and four suggested questions from the evaluation set,
  as full-width Teal Tint rows with a trailing arrow. Clicking one asks it.
- Loading: the textarea goes read-only (`aria-disabled`, Muted Paper fill, progress cursor) rather
  than disabled, so keyboard focus stays in it; Ask is disabled and shows the spinner. The result
  card holds "Searching the visits…" over skeleton lines and two plaque-shaped skeletons. A
  suggestion or Retry moves focus to the textarea before its own element unmounts. An always-mounted
  polite live region announces "Searching the visits…", "Answer ready, N sources" or "Not found in
  the record"; errors announce through their `role="alert"` card.
- Answer: the answer in `text-reading`, then "Sources" (`text-xs` semibold Muted Ink, not caps) and
  the citation plaques `V5 · L13–15` (accessible name "V5 · L13–15 (Visit 5, 2026-03-18)"). Plaques are 24px tall buttons, so they meet the 24px target
  minimum; the tooltip shows the visit and its date. The plaque whose lines are lit is filled with
  Wayfinding Yellow and `aria-pressed`. The first source is lit as soon as the answer arrives.
- Not found: the same card, a hollow ring marker in Muted Ink, "Not found in the record" in
  semibold ink and one muted line. Asking a new question clears the previous answer's highlight,
  so nothing stays lit behind a not-found answer.
- Error: the same card with Retry. Status 0 is calm (unplug icon, "Can't reach the backend", the
  start command); any other status shows a Fail Brick alert icon, "Couldn't answer this question"
  and the server's own detail.
- Retrieval: below a hairline separator, a ghost "Show retrieval N" toggle opens a compact mono
  table (rank, chunk ID, visit date, rerank score to three decimals). Collapsed by default.
- The Ask state lives in `AskProvider` (`frontend/src/state/ask.ts`) above the panel group, so tab
  switches and the wide/narrow layout change keep the question, the answer and the draft text.

### Draft note view
Built in `frontend/src/components/notes/` (`NoteView`, `SoapSection`, `NoteEditor`), with the
Markdown in `frontend/src/lib/note-markdown.ts` and the state in `NoteProvider`
(`frontend/src/state/note.ts`), above the panel group like the Ask store.
- Order down the centre pane: Heading 1 "Draft a SOAP note" and one intro line; a "Source"
  segmented control (two radios, Teal Tint on the chosen one: "Visit in the record" | "Pasted
  transcript"); then either a native `select` of visits (newest first, defaulting to the visit open
  in the transcript pane; changing it opens that visit) or a "Transcript text" `Textarea` with a
  hint on how speakers are read; then a one-line hint and the primary "Generate draft" button.
- While drafting: the select or textarea stays focusable but read-only (`aria-disabled`, Muted
  Paper fill); Generate is disabled with the spinner; focus moves to the source control first. An
  always-mounted polite live region says "Drafting the note…", then "Draft ready, N statements, M
  without a source line"; Copy and Download announce themselves there too.
- The note header is sticky at the top of the pane in every result state (drafting, error, empty,
  generated, editing), so the DRAFT plaque never scrolls away: `DraftPlaque` first, SYNTHETIC DATA
  on the right for record visits (not for a pasted transcript), the source as a Heading 3
  ("Visit 5 · Follow-up · 2026-03-18" or "Pasted transcript"), the statement counts, and the
  actions: Edit / Done editing, Copy as Markdown (shows "Copied" for 2s), Download .md.
- Sections: one card per SOAP section (Hairline border, lg radius, no nesting), Heading 2 at
  `text-lg` and a mono count. A sourced statement is a full-width button row: the statement in
  `text-reading` and a citation plaque (`L15, 17`) on the right. Resting the pointer on it for 120ms,
  focusing it, or clicking it lights its lines through `highlightLines`; click always replays the
  arrival. The row whose lines are lit gets Muted Paper and `aria-pressed`, and its plaque fills
  Wayfinding Yellow. An empty section says "Nothing for this section in the transcript."
- A pasted transcript's parsed turns go to the transcript pane (`showTranscript`, titled "Pasted
  transcript"), so its statements light its lines the same way.
- Empty note (all four sections empty): one calm card with the hollow marker, "No statements in
  this draft", a line on why, and "Draft again". Error: the Ask error card pattern ("Couldn't draft
  the note" with the server's detail, or the calm unplugged state) with Retry.
- Edit: Plate (shadcn registry) in one Card White frame: a small toolbar (bold, italic, section
  heading, subheading, quote, bulleted list; the pressed state is Teal Tint), a hint row about the
  `[L13-15]` markers, then the text in `text-reading`. It opens seeded from `noteToMarkdown`, which
  starts with the DRAFT blockquote. Every edit is serialised back to Markdown in the store, so
  leaving edit mode, switching tabs or the layout remount keep it; a Teal Tint notice then says the
  exports use the edited Markdown, with "Discard edits". Exports always start with the DRAFT line,
  and a note from a record visit carries SYNTHETIC DATA on its Source line; if an edit removed
  either, it goes back into the DRAFT blockquote. Plate and the Markdown parser load lazily on first
  Edit, behind a skeleton shaped like the editor. If that code fails to load, an error boundary
  shows a calm "Couldn't load the editor" card (unplug icon, Retry with a fresh load) above the
  unedited note; the rest of the app keeps working.
- Drafting again: with edits present, Generate (or Retry) first shows an inline Teal Tint row,
  "Generating a new draft replaces your edits." with Cancel and a primary "Replace edits" (focused;
  Escape cancels and focus returns to Generate). No modal: the note stays readable. The current
  draft and its edits stay until the new draft arrives: while it is on its way a Muted Paper status
  row says so, Edit is disabled and an open editor turns read-only. If the request fails, the error
  card ("Couldn't draft a new note", the detail, "The draft below is unchanged.", Retry) sits above
  the previous draft, which is untouched.

### Motion tokens
`--ease-out-quart` `cubic-bezier(0.25, 1, 0.5, 1)`; `--duration-micro` 120ms (hover, colour);
`--duration-state` 200ms (tabs, panels, toasts); `--duration-arrive` 240ms (citation draw);
`--duration-settle` 1200ms (wash settle). No page-load choreography and no entrance animations on
content. Skeletons (`Skeleton`) mark loading regions; spinners only appear inside buttons.

## Do's and Don'ts

### Do:
- **Do** keep wayfinding yellow exclusive to citations (The One Marker Rule).
- **Do** show SYNTHETIC DATA wherever patient data appears, using the `synthetic` badge.
- **Do** label every note "DRAFT: needs clinician review" with the two-segment plaque, first in the note header.
- **Do** render "Not found in the record" verbatim, in a calm neutral card.
- **Do** use mono with tabular figures for line numbers, dates, IDs and scores, and the sans for everything else.
- **Do** use the `text-reading` size for transcript lines, answers and note statements.
- **Do** keep the footer's out-of-scope line verbatim: "Not covered: access controls, audit logs, HIPAA compliance, review by a real physician."

### Don't:
- **Don't** use purple gradients, glassmorphism, emoji, gradient text, or a dark theme.
- **Don't** use yellow or amber for warnings, or red or amber on DRAFT.
- **Don't** put kickers or eyebrows above headings, or section numbers.
- **Don't** add pane shadows, nested cards, or a coloured bar down one side of a rounded box. (The
  transcript's margin mark is a gutter rule beside square rows, not a box accent.)
- **Don't** use pill-shaped badges; plaques use the xs radius.
- **Don't** animate page loads or content entrances; the citation arrival is the one authored moment.
