import type { ComponentProps, ReactNode } from "react"
import { CircleAlertIcon, RotateCwIcon, UnplugIcon } from "lucide-react"

import { CitationChip } from "@/components/ask/CitationChip"
import { RetrievalPanel } from "@/components/ask/RetrievalPanel"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import type { ApiError, AskResponse } from "@/lib/api"
import { cn } from "@/lib/utils"

/** The card every Ask result sits in: Card White, hairline border, no shadow. */
function ResultCard({ className, children, ...props }: ComponentProps<"section">) {
  return (
    <section className={cn("flex flex-col gap-3 rounded-2xl rounded-tl-md border bg-card px-4 py-3.5", className)} {...props}>
      {children}
    </section>
  )
}

/** An answer with its sources, or the calm "Not found in the record" outcome. */
export function AnswerCard({ response }: { response: AskResponse }) {
  if (!response.found) return <NotFoundCard response={response} />

  return (
    <ResultCard aria-label="Answer">
      <p className="text-reading whitespace-pre-line text-foreground">{response.answer}</p>

      {response.citations.length > 0 && (
        <div className="flex flex-col gap-2">
          <h4 className="text-xs font-semibold text-muted-foreground">
            {response.citations.length === 1 ? "Source" : "Sources"}
          </h4>
          <ul className="flex flex-wrap gap-2">
            {response.citations.map((citation) => (
              <li key={`${citation.visit_id}:${citation.line_start}-${citation.line_end}`}>
                <CitationChip citation={citation} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {response.retrieved.length > 0 && <><Separator /><RetrievalPanel retrieved={response.retrieved} /></>}
    </ResultCard>
  )
}

function NotFoundCard({ response }: { response: AskResponse }) {
  return (
    <ResultCard aria-label="Answer">
      <div className="flex items-start gap-3">
        {/* The hollow marker: an answer with nothing to point at. */}
        <span aria-hidden className="mt-1.5 size-3 shrink-0 rounded-full border-2 border-muted-foreground" />
        <div className="flex flex-col gap-1">
          <p className="text-reading font-semibold text-foreground">Not found in the record</p>
          <p className="text-sm text-muted-foreground">
            The visit transcripts don’t answer this question, so nothing is cited.
          </p>
        </div>
      </div>

      {response.retrieved.length > 0 && <><Separator /><RetrievalPanel retrieved={response.retrieved} /></>}
    </ResultCard>
  )
}

/** Shaped like an answer: a few lines of text, then two source plaques. */
export function AnswerLoading() {
  return (
    <ResultCard aria-busy="true" aria-label="Answer">
      <p className="text-sm text-muted-foreground">
        Searching the visits…
      </p>
      <div className="flex flex-col gap-2.5" aria-hidden>
        <Skeleton className="h-3.5 w-full" />
        <Skeleton className="h-3.5 w-11/12" />
        <Skeleton className="h-3.5 w-3/5" />
      </div>
      <div className="flex gap-2" aria-hidden>
        <Skeleton className="h-6 w-24 rounded-xs" />
        <Skeleton className="h-6 w-20 rounded-xs" />
      </div>
    </ResultCard>
  )
}

/**
 * A failed request. Status 0 means the backend isn't running, which is calm, not a fault; any other
 * status shows the server's own message.
 */
export function AnswerError({ error, onRetry, disabled }: { error: ApiError; onRetry: () => void; disabled: boolean }) {
  const unreachable = error.status === 0
  let message: ReactNode = error.detail
  if (unreachable) {
    message = (
      <>
        Start it with <code className="font-mono">npm run dev</code>, then try again.
      </>
    )
  }

  return (
    <ResultCard role="alert" aria-label="Answer">
      <div className="flex items-start gap-3">
        {unreachable ? (
          <UnplugIcon aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
        ) : (
          <CircleAlertIcon aria-hidden className="mt-0.5 size-5 shrink-0 text-fail" />
        )}
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold text-foreground">
            {unreachable ? "Can't reach the backend" : "Couldn't answer this question"}
          </p>
          <p className="text-sm text-muted-foreground">{message}</p>
        </div>
      </div>
      <Button type="button" size="sm" variant="outline" onClick={onRetry} disabled={disabled} className="self-start">
        <RotateCwIcon data-icon="inline-start" aria-hidden />
        Retry
      </Button>
    </ResultCard>
  )
}
