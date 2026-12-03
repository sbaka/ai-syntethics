import { useEffect, useState, type CSSProperties } from "react"
import { ArrowRightIcon, CircleIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"

/*
 * Placeholder that proves the design tokens load: type, palette, plaques, buttons and the
 * citation highlight. The workspace screens (Ask, Draft note, Eval, transcript) replace it.
 * Specimen lines are quoted from data/visits/visit-03.json (synthetic).
 */

const SPECIMEN_LINES = [
  { line: 9, speaker: "Clinician", text: "It's real progress. You've come down a long way from where we started. Our usual target is under 7%, though, so we're not quite there." },
  { line: 10, speaker: "Patient", text: "So, more medicine?" },
  { line: 11, speaker: "Clinician", text: "I think so. You're doing well on the ER, so I'd like to increase the metformin ER to 1000 mg twice a day. I'll send a new prescription for 1000 mg tablets, one with breakfast and one with dinner." },
  { line: 12, speaker: "Patient", text: "Will the stomach problems come back?" },
  { line: 13, speaker: "Clinician", text: "You might notice a little more for a week or two. It usually settles. If it doesn't, call me and we'll sort it out." },
]
const CITED = new Set([11])

type ApiStatus = "checking" | "connected" | "unreachable"

function useApiStatus(): ApiStatus {
  const [status, setStatus] = useState<ApiStatus>("checking")
  useEffect(() => {
    let live = true
    fetch("/api/health")
      .then((r) => live && setStatus(r.ok ? "connected" : "unreachable"))
      .catch(() => live && setStatus("unreachable"))
    return () => {
      live = false
    }
  }, [])
  return status
}

export default function App() {
  const apiStatus = useApiStatus()
  // Bumping the key remounts the lines, which replays the arrival animation.
  const [arrival, setArrival] = useState(0)

  return (
    <div className="grid min-h-svh grid-cols-[15rem_1fr] grid-rows-[1fr_auto]">
      <aside className="row-span-1 flex flex-col gap-6 bg-sidebar px-5 py-6 text-sidebar-foreground">
        <div className="flex flex-col gap-2">
          <p className="text-base font-bold tracking-tight">Clinical Notes</p>
          <Badge variant="synthetic" className="border-sidebar-border text-sidebar-muted-foreground">
            Synthetic data
          </Badge>
        </div>
        <Separator className="bg-sidebar-border" />
        <nav aria-label="Visits" className="flex flex-col gap-1 text-sm">
          <span className="flex items-center justify-between rounded-sm bg-sidebar-primary px-2.5 py-1.5 font-semibold text-sidebar-primary-foreground">
            Visit 3 <span className="font-mono text-xs tabular-nums">2025-09-12</span>
          </span>
          <span className="flex items-center justify-between rounded-sm px-2.5 py-1.5 text-sidebar-muted-foreground">
            Visit 4 <span className="font-mono text-xs tabular-nums">2025-12-02</span>
          </span>
        </nav>
        <p className="mt-auto flex items-center gap-2 text-xs text-sidebar-muted-foreground" role="status">
          <CircleIcon
            aria-hidden
            className={
              apiStatus === "connected"
                ? "size-2 fill-current text-sidebar-foreground"
                : "size-2"
            }
          />
          API {apiStatus}
        </p>
      </aside>

      <main className="grid content-start grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-x-10 gap-y-8 px-10 py-10">
        <header className="col-span-2 flex max-w-3xl flex-col gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-balance">Clinical Notes Assistant</h1>
          <p className="text-reading text-muted-foreground">
            Design tokens are loaded. Every answer points to the transcript lines it came from; open a
            citation to light them up.
          </p>
        </header>

        <section aria-labelledby="answer-heading" className="flex flex-col gap-5">
          <h2 id="answer-heading" className="text-lg font-semibold">
            When was metformin increased?
          </h2>
          <p className="text-reading max-w-prose">
            Metformin ER was increased to 1000 mg twice a day at the follow-up on 2025-09-12.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="cite" asChild>
              <button type="button" onClick={() => setArrival((n) => n + 1)}>
                V3 · L11
                <ArrowRightIcon data-icon="inline-end" aria-hidden />
              </button>
            </Badge>
          </div>

          <Separator />

          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold">Plaques and actions</h3>
            <div className="flex w-fit overflow-hidden rounded-xs">
              <Badge variant="draft" className="rounded-none">Draft</Badge>
              <span className="flex h-6 items-center bg-draft-muted px-2 text-xs font-semibold text-draft-muted-foreground">
                needs clinician review
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="success">Pass</Badge>
              <Badge variant="fail">Fail</Badge>
              <Badge variant="outline">Follow-up</Badge>
              <Badge variant="synthetic">Synthetic data</Badge>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button>Ask</Button>
              <Button variant="outline">Draft note</Button>
              <Button variant="ghost">Run evaluation</Button>
              <Button disabled>Generating…</Button>
            </div>
          </div>
        </section>

        <section
          aria-label="Transcript specimen, visit 3"
          className="self-start overflow-hidden rounded-lg border bg-card"
        >
          <header className="flex items-baseline justify-between gap-4 border-b px-4 py-3">
            <h2 className="text-sm font-semibold">Visit 3 · Follow-up</h2>
            <span className="font-mono text-xs text-muted-foreground tabular-nums">2025-09-12</span>
          </header>
          <ol key={arrival} className="flex flex-col py-2">
            {SPECIMEN_LINES.map((turn, i) => (
              <li
                key={turn.line}
                data-cited={CITED.has(turn.line) ? (arrival > 0 ? "arriving" : "lit") : undefined}
                style={{ "--cite-index": i } as CSSProperties}
                className="grid grid-cols-[2.75rem_1fr] items-baseline gap-x-2 px-2"
              >
                <span className="cite-number justify-self-end px-1.5 py-0.5 text-right">{turn.line}</span>
                <p className="cite-text text-reading rounded-xs px-2 py-1">
                  <span className="font-semibold">{turn.speaker}: </span>
                  {turn.text}
                </p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t bg-background px-5 py-2.5 text-xs text-muted-foreground">
        <Badge variant="synthetic">Synthetic data</Badge>
        <span>Drafts require clinician review</span>
        <span aria-hidden>·</span>
        <span>Not covered: access controls, audit logs, HIPAA compliance, review by a real physician.</span>
      </footer>
    </div>
  )
}
