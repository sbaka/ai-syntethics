import { Badge } from "@/components/ui/badge"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { Citation } from "@/lib/api"
import { visitLabel, visitShortLabel } from "@/lib/record"
import { cn } from "@/lib/utils"
import { citationLines } from "@/state/ask"
import { useSelection } from "@/state/selection"

/** "13–15" for a range, "13" for a single line. */
function lineRange(citation: Citation): string {
  const lines = citationLines(citation)
  const first = lines[0]
  const last = lines[lines.length - 1]
  return first === last ? `${first}` : `${first}–${last}`
}

/**
 * A citation plaque, `V5 · L13–15`. Clicking it opens that visit in the transcript pane and lights
 * the cited lines. The plaque whose lines are lit right now is filled yellow.
 */
export function CitationChip({ citation }: { citation: Citation }) {
  const { highlight, highlightLines } = useSelection()
  const lines = citationLines(citation)
  const active =
    highlight?.visitId === citation.visit_id &&
    highlight.lines.length === lines.length &&
    highlight.lines.every((line, i) => line === lines[i])

  const range = lineRange(citation)

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant="cite" asChild>
          <button
            type="button"
            aria-pressed={active}
            onClick={() => highlightLines(citation.visit_id, lines)}
            className={cn(
              "h-6 cursor-pointer px-2 text-xs font-medium transition-colors duration-(--duration-micro) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-0",
              // The plaque whose lines are lit now: filled, like the lit line numbers.
              active && "bg-cite! font-semibold",
            )}
          >
            {/* One inline span, so the spaces around the dot survive in the accessible name. */}
            <span>
              {visitShortLabel(citation.visit_id)} <span className="text-cite-foreground/60">·</span> L{range}
            </span>
            {/* The accessible name keeps the visible text and adds what the tooltip shows. */}
            <span className="sr-only">
              ({visitLabel(citation.visit_id)}, {citation.visit_date})
            </span>
          </button>
        </Badge>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={6}>
        <span>{visitLabel(citation.visit_id)}</span>
        <time dateTime={citation.visit_date} className="font-mono tabular-nums">
          {citation.visit_date}
        </time>
      </TooltipContent>
    </Tooltip>
  )
}
