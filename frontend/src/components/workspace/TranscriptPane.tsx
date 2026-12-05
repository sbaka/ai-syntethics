import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { ArrowDownToLineIcon, FileTextIcon, XIcon } from "lucide-react"

import type { Turn, Visit } from "@/lib/api"
import { formatDate, formatLines, loadVisit, visitCache, visitLabel, visitShortLabel } from "@/lib/record"
import { useRequest } from "@/lib/use-request"
import { PASTED_TRANSCRIPT_ID, useSelection } from "@/state/selection"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { LoadError } from "@/components/workspace/LoadError"

/**
 * The right-hand pane. Shows whatever the selection store points at: a stored visit
 * (`setVisit` / `highlightLines`) or a transcript that isn't in the record (`showTranscript`).
 */
export function TranscriptPane({
  emptyMessage = "Choose a session to read its transcript.",
  demoVisits,
}: {
  /** Shown when nothing is selected. */
  emptyMessage?: string
  demoVisits: Visit[]
}) {
  const { visitId, highlight, highlightKey, pasted, pastedKey, highlightLines, clearHighlight } = useSelection()
  const isPasted = visitId === PASTED_TRANSCRIPT_ID
  const demo = demoVisits.find((visit) => visit.id === visitId)
  const storedVisit = useRequest(isPasted || demo ? null : visitId, loadVisit, visitCache)
  const visit = demo ? { status: "success" as const, data: demo } : storedVisit
  const lines = highlight && highlight.visitId === visitId ? highlight.lines : null

  const highlightControls =
    lines && visitId ? (
      <div className="flex items-center gap-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge variant="cite" asChild>
              <button type="button" onClick={() => highlightLines(visitId, lines)}>
                {isPasted ? formatLines(lines) : `${visitShortLabel(visitId)} · ${formatLines(lines)}`}
                <ArrowDownToLineIcon data-icon="inline-end" aria-hidden />
              </button>
            </Badge>
          </TooltipTrigger>
          <TooltipContent>Show the highlighted lines</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-xs" onClick={clearHighlight} aria-label="Clear highlight">
              <XIcon aria-hidden />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Clear highlight</TooltipContent>
        </Tooltip>
      </div>
    ) : null

  if (isPasted) {
    return (
      <PaneFrame
        title={pasted?.title ?? "Pasted transcript"}
        meta={pasted ? `${pasted.turns.length} lines · not saved to the record` : null}
        controls={highlightControls}
      >
        {pasted && pasted.turns.length > 0 ? (
          <TranscriptView key={`pasted-${pastedKey}`} turns={pasted.turns} highlightLines={lines} highlightKey={highlightKey} />
        ) : (
          <EmptyTranscript>This transcript has no lines.</EmptyTranscript>
        )}
      </PaneFrame>
    )
  }

  if (visitId === null || visit.status === "idle") {
    return (
      <PaneFrame title="Transcript">
        <EmptyTranscript>{emptyMessage}</EmptyTranscript>
      </PaneFrame>
    )
  }

  if (visit.status === "error") {
    return (
      <PaneFrame title={visitLabel(visitId)}>
        <LoadError error={visit.error} onRetry={storedVisit.retry} className="px-6 py-8" />
      </PaneFrame>
    )
  }

  if (visit.status === "loading") {
    return (
      <PaneFrame title={visitLabel(visitId)} meta={<Skeleton className="h-3.5 w-44 rounded-xs" />} synthetic>
        <TranscriptSkeleton />
      </PaneFrame>
    )
  }

  const v = visit.data
  return (
    <PaneFrame
      title={`${visitLabel(v.id)} · ${v.visit_type}`}
      meta={
        <>
          <time dateTime={v.date} className="font-mono tabular-nums">
            {formatDate(v.date)}
          </time>{" "}
          · {v.clinician}
        </>
      }
      controls={highlightControls}
      synthetic
    >
      <TranscriptView key={v.id} turns={v.turns} highlightLines={lines} highlightKey={highlightKey} />
    </PaneFrame>
  )
}

function PaneFrame({
  title,
  meta,
  controls,
  synthetic = false,
  children,
}: {
  title: string
  meta?: ReactNode
  controls?: ReactNode
  synthetic?: boolean
  children: ReactNode
}) {
  return (
    <section aria-label="Transcript" className="flex h-full min-h-0 flex-col bg-card">
      <header className="flex min-h-16 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b bg-background/60 px-4 py-2.5">
        <div className="flex min-w-0 flex-col">
          <h2 className="truncate text-sm font-semibold">{title}</h2>
          {meta && <div className="truncate text-xs text-muted-foreground">{meta}</div>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {controls}
          {synthetic && <Badge variant="synthetic">Synthetic data</Badge>}
        </div>
      </header>
      {children}
    </section>
  )
}

function EmptyTranscript({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-8 text-center text-sm text-muted-foreground">
      <FileTextIcon aria-hidden className="size-6 text-border" strokeWidth={1.5} />
      <p className="max-w-[28ch]">{children}</p>
    </div>
  )
}

const SKELETON_WIDTHS = ["82%", "46%", "91%", "64%", "75%", "38%", "88%", "57%", "70%", "49%", "84%", "61%"]

function TranscriptSkeleton() {
  return (
    <div aria-busy aria-label="Loading transcript" className="flex flex-col gap-3.5 py-4 pr-6 pl-3">
      {SKELETON_WIDTHS.map((width, i) => (
        <div key={i} className="grid grid-cols-[2.75rem_1fr] items-center gap-x-2">
          <Skeleton className="h-3 w-4 justify-self-end rounded-xs" />
          <Skeleton className="h-4 rounded-xs" style={{ width }} />
        </div>
      ))}
    </div>
  )
}

type Arrival = { key: number; mode: "arriving" | "lit" }

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

/**
 * Numbered transcript lines with the citation highlight. Pure with respect to the store, so any
 * view can render a transcript with it: pass `turns`, the lines to light, and a key that changes
 * whenever the arrival should replay.
 *
 * Order of events for a new highlight: scroll the cited range to the centre of the pane
 * (smooth unless reduced motion), then light the lines with the arrival animation.
 */
export function TranscriptView({
  turns,
  highlightLines,
  highlightKey,
}: {
  turns: Turn[]
  highlightLines: number[] | null
  highlightKey: number
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [arrival, setArrival] = useState<Arrival | null>(null)
  // The highlight key each line was last lit with. A row's React key includes it, so a new
  // arrival remounts (and replays) the lit rows, while a cleared row keeps its element and
  // fades out through the CSS transition.
  const [litWith, setLitWith] = useState<ReadonlyMap<number, number>>(() => new Map())

  const linesSignature = highlightLines?.join(",") ?? ""

  useEffect(() => {
    const container = scrollRef.current
    if (!container || !highlightLines || highlightLines.length === 0) {
      setArrival(null)
      return
    }
    const first = container.querySelector<HTMLElement>(`[data-line="${highlightLines[0]}"]`)
    const last = container.querySelector<HTMLElement>(`[data-line="${highlightLines[highlightLines.length - 1]}"]`)
    if (!first || !last) {
      setArrival(null)
      return
    }

    const light = (mode: Arrival["mode"]) => {
      setLitWith((prev) => {
        const next = new Map(prev)
        for (const line of highlightLines) next.set(line, highlightKey)
        return next
      })
      setArrival({ key: highlightKey, mode })
    }

    const reduce = prefersReducedMotion()
    const box = container.getBoundingClientRect()
    const top = first.getBoundingClientRect().top
    const bottom = last.getBoundingClientRect().bottom
    const inset = 24
    // Centre the cited range; if it is taller than the pane, align its start near the top.
    const offset = bottom - top > box.height - 2 * inset ? top - box.top - inset : (top + bottom) / 2 - (box.top + box.height / 2)
    const maxScroll = container.scrollHeight - container.clientHeight
    const target = Math.min(maxScroll, Math.max(0, container.scrollTop + offset))
    // Already in place: fully visible and near the middle of the pane, or as close as scrolling gets.
    // A scroll of under 2px is a no-op that fires no scrollend, so it counts as in place too
    // (this covers the first and last lines, which can't be scrolled any closer to the centre).
    const inView =
      Math.abs(target - container.scrollTop) < 2 ||
      (top >= box.top + inset && bottom <= box.bottom - inset && Math.abs(offset) < box.height * 0.2)

    if (inView || reduce) {
      if (!inView) container.scrollTop = target
      light(reduce ? "lit" : "arriving")
      return
    }

    setArrival(null)
    let done = false
    const arrive = () => {
      if (done) return
      done = true
      light("arriving")
    }
    container.scrollTo({ top: target, behavior: "smooth" })
    container.addEventListener("scrollend", arrive, { once: true })
    const fallback = window.setTimeout(arrive, 900)
    return () => {
      done = true
      container.removeEventListener("scrollend", arrive)
      window.clearTimeout(fallback)
    }
    // linesSignature stands in for highlightLines, whose identity may change on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightKey, linesSignature, turns])

  // Only light lines once this highlight has arrived (never with a previous arrival's state).
  const cited = arrival && arrival.key === highlightKey && highlightLines ? new Set(highlightLines) : null
  const firstCited = highlightLines?.[0]

  return (
    <div
      ref={scrollRef}
      role="region"
      aria-label="Transcript lines"
      // Focusable so the transcript scrolls with the keyboard (it has no focusable children).
      tabIndex={0}
      className="relative min-h-0 flex-1 overflow-y-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
    >
      <ol className="flex flex-col py-4 pr-6 pl-3">
        {turns.map((turn) => {
          const isCited = cited?.has(turn.line) ?? false
          const index = isCited && highlightLines ? highlightLines.indexOf(turn.line) : 0
          return (
            <li
              key={`${turn.line}:${litWith.get(turn.line) ?? 0}`}
              data-line={turn.line}
              data-cited={isCited && arrival ? arrival.mode : undefined}
              aria-current={isCited && turn.line === firstCited ? "location" : undefined}
              style={{ "--cite-index": index } as CSSProperties}
              className="cite-row grid grid-cols-[2.75rem_1fr] items-baseline gap-x-2"
            >
              <span className="cite-number justify-self-end px-1.5 py-0.5 text-right">{turn.line}</span>
              <p className="cite-text text-reading max-w-prose rounded-xs px-2 py-1">
                <span className="font-semibold">{turn.speaker}:</span> {turn.text}
              </p>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
