import { useEffect, useRef } from "react"
import { CircleOffIcon } from "lucide-react"

import type { NoteStatement } from "@/lib/api"
import { formatLines } from "@/lib/record"
import { cn } from "@/lib/utils"
import { useSelection } from "@/state/selection"

/** How long the pointer rests on a statement before its lines light, so a pass across rows doesn't. */
const HOVER_INTENT_MS = 120

/**
 * One SOAP section: a card with its statements. Each sourced statement is a button: resting the
 * pointer on it, focusing it or clicking it lights its source lines in the transcript pane.
 * A statement with no valid source line is marked unsupported and has nothing to light.
 */
export function SoapSection({
  title,
  statements,
  transcriptId,
}: {
  title: string
  statements: NoteStatement[]
  /** The transcript the line numbers refer to: a visit ID, or the pasted transcript's ID. */
  transcriptId: string
}) {
  const headingId = `soap-${title.toLowerCase()}`
  const unsupported = statements.filter((s) => !s.supported).length

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3 rounded-lg border bg-card px-6 pt-5 pb-4">
      <header className="flex items-baseline justify-between gap-4">
        <h3 id={headingId} className="text-lg font-semibold">
          {title}
        </h3>
        <p className="font-mono text-xs text-muted-foreground tabular-nums">
          {statements.length} {statements.length === 1 ? "statement" : "statements"}
          {unsupported > 0 && <span className="text-unsupported"> · {unsupported} without a source</span>}
        </p>
      </header>

      {statements.length === 0 ? (
        <p className="pb-1 text-sm text-muted-foreground">Nothing for this section in the transcript.</p>
      ) : (
        <ul className="-mx-3 flex flex-col">
          {statements.map((statement, i) => (
            <li key={`${i}:${statement.text}`}>
              {statement.supported && statement.source_lines.length > 0 ? (
                <SourcedStatement statement={statement} transcriptId={transcriptId} />
              ) : (
                <UnsupportedStatement statement={statement} />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function sameLines(a: number[], b: number[]): boolean {
  const sorted = [...new Set(b)].sort((x, y) => x - y)
  return a.length === sorted.length && a.every((line, i) => line === sorted[i])
}

function SourcedStatement({ statement, transcriptId }: { statement: NoteStatement; transcriptId: string }) {
  const { highlight, highlightLines } = useSelection()
  const timer = useRef<number | undefined>(undefined)
  const lines = statement.source_lines
  const active = highlight?.visitId === transcriptId && sameLines(highlight.lines, lines)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  // Hover and focus light the lines once; resting on lines that are already lit doesn't replay.
  const preview = () => {
    if (!active) highlightLines(transcriptId, lines)
  }
  const onPointerEnter = () => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(preview, HOVER_INTENT_MS)
  }
  const onPointerLeave = () => window.clearTimeout(timer.current)

  return (
    <button
      type="button"
      aria-pressed={active}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onFocus={preview}
      // A click always replays the arrival, so the clinician can find the lines again.
      onClick={() => highlightLines(transcriptId, lines)}
      className={cn(
        "group grid w-full grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 rounded-md px-3 py-1.5 text-left transition-colors duration-(--duration-micro)",
        "hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring",
        active && "bg-muted",
      )}
    >
      <span className="text-reading text-foreground">{statement.text}</span>
      <span
        className={cn(
          "inline-flex h-5 items-center rounded-xs border border-cite-edge bg-cite-wash px-1.5 font-mono text-xs whitespace-nowrap text-cite-foreground tabular-nums transition-colors duration-(--duration-micro)",
          "group-hover:bg-cite",
          active && "bg-cite! font-semibold",
        )}
      >
        <span className="sr-only">, source lines </span>
        {formatLines(lines)}
      </span>
    </button>
  )
}

function UnsupportedStatement({ statement }: { statement: NoteStatement }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 rounded-md bg-unsupported-wash px-3 py-1.5">
      <span className="text-reading text-foreground">{statement.text}</span>
      <span className="inline-flex h-5 items-center gap-1 rounded-xs border border-unsupported/50 px-1.5 text-xs font-semibold whitespace-nowrap text-unsupported">
        <CircleOffIcon aria-hidden className="size-3" />
        No source line
      </span>
    </div>
  )
}
