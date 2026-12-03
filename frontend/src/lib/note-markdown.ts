/**
 * The draft SOAP note as Markdown: the text the editor starts from, and what Copy and Download
 * hand over.
 *
 *   > **DRAFT: needs clinician review**
 *   >
 *   > Source: Visit 5 · Follow-up · 2026-03-18 · SYNTHETIC DATA
 *
 *   ## Subjective
 *
 *   - Dry, tickly cough for about two months. [L4-6]
 *   - Statement with no valid source line. _(unsupported)_
 *   …
 */
import type { NoteStatement, SoapNote } from "@/lib/api"

/** The first line of every exported note. */
export const DRAFT_LINE = "> **DRAFT: needs clinician review**"

/** Carried by every exported note drafted from a record visit: the record is synthetic. */
export const SYNTHETIC_LABEL = "SYNTHETIC DATA"

export const SOAP_SECTIONS = [
  { key: "subjective", title: "Subjective" },
  { key: "objective", title: "Objective" },
  { key: "assessment", title: "Assessment" },
  { key: "plan", title: "Plan" },
] as const satisfies readonly { key: keyof SoapNote; title: string }[]

/** Sorted lines as ASCII ranges for plain-text export: [13, 14, 15, 20] → "13-15, 20". */
export function lineRanges(lines: number[]): string {
  const sorted = [...new Set(lines)].sort((a, b) => a - b)
  const ranges: string[] = []
  for (let i = 0; i < sorted.length; ) {
    let j = i
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++
    ranges.push(i === j ? `${sorted[i]}` : `${sorted[i]}-${sorted[j]}`)
    i = j + 1
  }
  return ranges.join(", ")
}

/** Escape the characters that would turn statement text into Markdown syntax. */
function escapeInline(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .trim()
    .replace(/([\\`*_[\]<>|])/g, "\\$1")
    .replace(/^([#+-]|\d+[.)])(?=\s)/, "\\$1")
}

function statementLine(statement: NoteStatement): string {
  const text = escapeInline(statement.text)
  if (!statement.supported || statement.source_lines.length === 0) return `- ${text} _(unsupported)_`
  return `- ${text} [L${lineRanges(statement.source_lines)}]`
}

/** True when the note has no statements in any section. */
export function isEmptyNote(note: SoapNote): boolean {
  return SOAP_SECTIONS.every(({ key }) => note[key].length === 0)
}

/**
 * The note as Markdown. `visitLabel` names the source ("Visit 5 · Follow-up · 2026-03-18"), and the
 * Source line then ends "· SYNTHETIC DATA"; null means a pasted transcript, which is the
 * clinician's own text and isn't labelled synthetic.
 */
export function noteToMarkdown(note: SoapNote, visitLabel: string | null): string {
  const source = visitLabel ? `${escapeInline(visitLabel)} · ${SYNTHETIC_LABEL}` : "pasted transcript"
  const out = [DRAFT_LINE, ">", `> Source: ${source}`]
  for (const { key, title } of SOAP_SECTIONS) {
    out.push("", `## ${title}`, "")
    const statements = note[key]
    if (statements.length === 0) out.push("_Nothing for this section in the transcript._")
    else out.push(...statements.map(statementLine))
  }
  return `${out.join("\n")}\n`
}

/**
 * Edited Markdown always leaves with the DRAFT line first: if an edit removed it, it goes back on
 * top before the note is copied or downloaded.
 */
export function withDraftLine(markdown: string): string {
  const body = markdown.replace(/^﻿/, "")
  if (/^\s*>\s*\*\*DRAFT: needs clinician review\*\*/.test(body)) return body.endsWith("\n") ? body : `${body}\n`
  return `${DRAFT_LINE}\n\n${body.replace(/^\s+/, "")}${body.endsWith("\n") ? "" : "\n"}`
}

/**
 * What Copy and Download hand over: the Markdown with the DRAFT line first and, for a note drafted
 * from a record visit, the SYNTHETIC DATA label. An edit that removed either gets it back, inside
 * the DRAFT blockquote.
 */
export function exportMarkdown(markdown: string, synthetic: boolean): string {
  const body = withDraftLine(markdown)
  if (!synthetic || body.includes(SYNTHETIC_LABEL)) return body
  const firstBreak = body.indexOf("\n")
  return `${body.slice(0, firstBreak)}\n>\n> ${SYNTHETIC_LABEL}${body.slice(firstBreak)}`
}

/** "visit-05" → "draft-note-visit-05.md"; a pasted transcript → "draft-note-pasted.md". */
export function noteFileName(visitId: string | null): string {
  const slug = (visitId ?? "pasted").replace(/[^a-z0-9-]+/gi, "-").toLowerCase()
  return `draft-note-${slug}.md`
}
