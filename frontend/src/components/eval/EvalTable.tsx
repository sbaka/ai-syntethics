import { useState } from "react"
import { CheckIcon, XIcon } from "lucide-react"

import { CitationChip } from "@/components/ask/CitationChip"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import type { EvalItemResult } from "@/lib/api"
import { cn } from "@/lib/utils"

/** Why a question failed, in plain words. Null for a pass. */
function failureReason(item: EvalItemResult): string | null {
  if (item.correct) return null
  if (item.error) return `The question could not be answered: ${item.error}`
  if (item.expected_found && item.got_found === false) return "Said not found, but the record has the answer."
  if (!item.expected_found && item.got_found) return "Gave an answer, but the record has none."
  if (!item.answer_ok) return "The answer doesn’t match the expected one."
  if (!item.citation_ok) return "Cited the wrong lines."
  return "Marked incorrect."
}

function Result({ pass }: { pass: boolean }) {
  return pass ? (
    <span className="inline-flex items-center gap-1.5 font-medium text-success">
      <CheckIcon aria-hidden className="size-4" />
      Pass
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 font-semibold text-fail">
      <XIcon aria-hidden className="size-4" />
      Fail
    </span>
  )
}

function Got({ item }: { item: EvalItemResult }) {
  const reason = failureReason(item)
  return (
    <div className="flex flex-col gap-1">
      {item.got_found === null ? (
        <span className="text-muted-foreground">No result</span>
      ) : item.got_found ? (
        <>
          <span className="font-medium">Answer</span>
          {item.answer && <span className="text-foreground">{item.answer}</span>}
        </>
      ) : (
        <span className="text-muted-foreground">Not found</span>
      )}
      {reason && <span className="text-xs font-medium text-fail">{reason}</span>}
      {item.citations.length > 0 && (
        <ul aria-label="Sources" className="flex flex-wrap gap-1.5 pt-0.5">
          {item.citations.map((citation) => (
            <li key={`${citation.visit_id}:${citation.line_start}-${citation.line_end}`}>
              <CitationChip citation={citation} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * The per-question results: a pass or fail, what was expected, what came back, and the sources.
 * Failed rows carry a brick tint and a Fail label, and can be shown on their own.
 */
export function EvalTable({ items, pending = 0 }: { items: EvalItemResult[]; pending?: number }) {
  const [failuresOnly, setFailuresOnly] = useState(false)
  const failed = items.filter((item) => !item.correct).length
  const shown = failuresOnly ? items.filter((item) => !item.correct) : items

  return (
    <section aria-labelledby="eval-questions" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="eval-questions" className="text-lg font-semibold">
          Questions
          <span className="ml-3 font-mono text-sm font-normal text-muted-foreground tabular-nums">
            {items.length} run{failed > 0 && <>, {failed} failed</>}
          </span>
        </h3>
        {failed > 0 && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-pressed={failuresOnly}
            onClick={() => setFailuresOnly((on) => !on)}
            className={cn(
              failuresOnly &&
                "border-primary bg-secondary text-secondary-foreground",
            )}
          >
            {failuresOnly ? "Show all questions" : "Show failures only"}
          </Button>
        )}
      </div>

      <div className="overflow-hidden rounded-lg border bg-card">
        <Table className="table-fixed">
          <caption className="sr-only">
            Evaluation results, one row per question
          </caption>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-18 px-4">Result</TableHead>
              <TableHead className="w-[34%]">Question</TableHead>
              <TableHead className="w-22">Expected</TableHead>
              <TableHead className="pr-4">Got</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((item) => (
              <TableRow
                key={item.id}
                className={cn(
                  "[&>td]:align-top",
                  !item.correct && "bg-fail-wash hover:bg-fail-wash",
                )}
              >
                <TableCell className="px-4 py-3 whitespace-normal">
                  <Result pass={item.correct} />
                </TableCell>
                <TableCell className="py-3 whitespace-normal">
                  <span className="mr-2 font-mono text-xs text-muted-foreground">
                    {item.id}
                  </span>
                  {item.question}
                </TableCell>
                <TableCell className="py-3 whitespace-normal text-muted-foreground">
                  {item.expected_found ? "Answer" : "Not found"}
                </TableCell>
                <TableCell className="py-3 pr-4 whitespace-normal">
                  <Got item={item} />
                </TableCell>
              </TableRow>
            ))}
            {pending > 0 && !failuresOnly && (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={4}
                  className="px-4 py-3 text-muted-foreground"
                >
                  <span className="font-mono tabular-nums">{pending}</span> more
                  to run
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
