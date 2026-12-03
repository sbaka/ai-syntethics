import { useId, useState } from "react"
import { ChevronRightIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { ScoredChunk } from "@/lib/api"
import { cn } from "@/lib/utils"

/**
 * The retrieval detail behind an answer: the chunks the reranker scored, best first.
 * Collapsed by default; "Show retrieval" opens it.
 */
export function RetrievalPanel({ retrieved }: { retrieved: ScoredChunk[] }) {
  const [open, setOpen] = useState(false)
  const panelId = useId()

  return (
    <div className="flex flex-col gap-3">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
        className="-ml-2 self-start text-muted-foreground hover:text-foreground"
      >
        <ChevronRightIcon
          data-icon="inline-start"
          aria-hidden
          className={cn("transition-transform duration-(--duration-state) ease-out-quart", open && "rotate-90")}
        />
        {open ? "Hide retrieval" : "Show retrieval"}
        <span className="font-mono text-xs text-muted-foreground tabular-nums">{retrieved.length}</span>
      </Button>

      {open && (
        <div id={panelId}>
          {retrieved.length === 0 ? (
            <p className="text-sm text-muted-foreground">No transcript chunks were retrieved for this question.</p>
          ) : (
            <Table className="text-xs">
              <caption className="sr-only">Retrieved transcript chunks, best rerank score first</caption>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="h-8 w-8 px-2 text-right text-muted-foreground">#</TableHead>
                  <TableHead className="h-8 px-2 text-muted-foreground">Chunk</TableHead>
                  <TableHead className="h-8 px-2 text-muted-foreground">Visit date</TableHead>
                  <TableHead className="h-8 px-2 text-right text-muted-foreground">Rerank score</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="font-mono tabular-nums">
                {retrieved.map((scored, index) => (
                  <TableRow key={scored.chunk.id}>
                    <TableCell className="px-2 py-1.5 text-right text-muted-foreground">{index + 1}</TableCell>
                    <TableCell className="px-2 py-1.5">{scored.chunk.id}</TableCell>
                    <TableCell className="px-2 py-1.5 text-muted-foreground">
                      <time dateTime={scored.chunk.visit_date}>{scored.chunk.visit_date}</time>
                    </TableCell>
                    <TableCell className="px-2 py-1.5 text-right">{scored.rerank_score.toFixed(3)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      )}
    </div>
  )
}
