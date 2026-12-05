import { BookOpenIcon, ChevronRightIcon, RefreshCwIcon } from "lucide-react"

import { CitationChip } from "@/components/ask/CitationChip"
import { AiMessageIcon } from "@/components/ui/ai-icons"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { LoadError } from "@/components/workspace/LoadError"
import { PatientAvatar } from "@/components/workspace/PatientAvatar"
import type { AskResponse, Patient, VisitSummary } from "@/lib/api"
import { ageFrom, formatDate } from "@/lib/record"
import type { RequestState } from "@/lib/use-request"

const SEX_LABEL: Record<string, string> = { F: "Female", M: "Male", X: "Other" }

export function ClientOverview({
  patient,
  overview,
  sessionCount,
  latest,
  onOpenVisit,
}: {
  patient: RequestState<Patient> & { retry(): void }
  overview: RequestState<AskResponse> & { retry(): void }
  sessionCount: number
  latest?: VisitSummary
  onOpenVisit(id: string): void
}) {
  if (patient.status === "error") {
    return <LoadError error={patient.error} onRetry={patient.retry} className="p-5" />
  }

  if (patient.status !== "success") {
    return (
      <div className="space-y-5 p-5" aria-busy="true" aria-label="Loading client overview">
        <Skeleton className="h-16 rounded-xl" />
        <Skeleton className="h-32 rounded-xl" />
      </div>
    )
  }

  const client = patient.data
  const demographics = [
    client.dob ? ageFrom(client.dob) + " years old" : "",
    client.sex ? SEX_LABEL[client.sex] ?? client.sex : "",
  ].filter(Boolean).join(" · ")
  const summary = overview.status === "success" && overview.data.found ? overview.data : null

  return (
    <div className="space-y-5 px-4 py-5 sm:px-5">
      <div className="flex items-center gap-3">
        <PatientAvatar name={client.name} className="size-12 text-lg" />
        <div className="min-w-0">
          <h2 className="break-words text-lg leading-tight font-bold tracking-tight">{client.name}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{demographics || "Client profile"}</p>
        </div>
      </div>

      <Card className="gap-3 rounded-xl bg-summary py-4 ring-assistant-foreground/14">
        <CardHeader className="flex items-center gap-2.5">
          <AiMessageIcon className="size-4 text-assistant-foreground" />
          <h3 className="text-sm font-bold">AI overview</h3>
        </CardHeader>
        <CardContent className="space-y-3">
          {summary ? (
            <>
              <p className="text-reading leading-[1.55] text-pretty">{summary.answer}</p>
              <ul aria-label="Overview sources" className="flex flex-wrap gap-1.5">
                {summary.citations.map((citation) => (
                  <li key={citation.visit_id + ":" + citation.line_start + "-" + citation.line_end}>
                    <CitationChip citation={citation} />
                  </li>
                ))}
              </ul>
            </>
          ) : overview.status === "loading" ? (
            <div className="space-y-2.5" role="status" aria-label="Generating client overview">
              <Skeleton className="h-3.5 bg-assistant" />
              <Skeleton className="h-3.5 w-11/12 bg-assistant" />
              <Skeleton className="h-3.5 w-2/3 bg-assistant" />
            </div>
          ) : overview.status === "error" ? (
            <>
              <p className="text-sm text-muted-foreground">
                {overview.error.status === 503 ? "AI is unavailable. Check the backend's AI configuration." : "Couldn't generate the overview. Try again."}
              </p>
              <Button variant="outline" size="sm" onClick={overview.retry}>
                <RefreshCwIcon aria-hidden /> Try again
              </Button>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {overview.status === "idle" ? "The overview uses saved session transcripts." : "There is no supported overview in the record yet."}
            </p>
          )}
        </CardContent>
      </Card>

      <section aria-label="Session activity" className="space-y-2.5 border-t pt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-muted-foreground">Latest session</h3>
          <span className="text-xs text-muted-foreground tabular-nums">{sessionCount} {sessionCount === 1 ? "session" : "sessions"}</span>
        </div>
        {latest ? (
          <Button type="button" variant="outline" onClick={() => onOpenVisit(latest.id)} className="h-auto min-h-[3.5rem] w-full justify-start gap-2.5 bg-card px-2.5 py-2">
            <BookOpenIcon aria-hidden className="text-primary" />
            <span className="min-w-0 flex-1 text-left">
              <span className="block truncate font-semibold">{latest.visit_type}</span>
              <time dateTime={latest.date} className="block text-xs text-muted-foreground">{formatDate(latest.date)}</time>
            </span>
            <ChevronRightIcon aria-hidden className="size-3.5 text-muted-foreground" />
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">No saved sessions yet.</p>
        )}
      </section>
    </div>
  )
}
