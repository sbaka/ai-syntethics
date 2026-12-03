import { useRef, type ReactNode } from "react"
import { CircleAlertIcon, Loader2Icon, PlayIcon, RotateCwIcon, UnplugIcon } from "lucide-react"

import { EvalTable } from "@/components/eval/EvalTable"
import { RunProgress, ScoreHeader, ScoreHeaderSkeleton } from "@/components/eval/ScoreHeader"
import { Button } from "@/components/ui/button"
import type { ApiError } from "@/lib/api"
import { cn } from "@/lib/utils"
import { EVAL_QUESTION_COUNT, useEval, type EvalRun, type LatestEval } from "@/state/eval"

/** What the polite live region says. Announced at the start, every fifth question and the end. */
function liveMessage(latest: LatestEval, run: EvalRun): string {
  if (run.status === "running") {
    const done = run.items.length
    if (done === 0) return "Evaluation started"
    return done % 5 === 0 ? `${done} of ${EVAL_QUESTION_COUNT} questions run` : ""
  }
  if (run.status === "done" && latest.status === "success") {
    const { items, total } = latest.summary
    return `Evaluation finished: ${items.filter((item) => item.correct).length} of ${total} correct`
  }
  return ""
}

function RunButton({
  running,
  onRun,
  ref,
}: {
  running: boolean
  onRun: () => void
  ref: React.Ref<HTMLButtonElement>
}) {
  return (
    // aria-disabled rather than disabled while running: the button keeps keyboard focus.
    <Button
      ref={ref}
      type="button"
      aria-disabled={running || undefined}
      onClick={() => {
        if (!running) onRun()
      }}
      className={cn(running && "cursor-progress opacity-70")}
    >
      {running ? (
        <Loader2Icon data-icon="inline-start" aria-hidden className="animate-spin" />
      ) : (
        <PlayIcon data-icon="inline-start" aria-hidden />
      )}
      {running ? "Running…" : "Run evaluation"}
    </Button>
  )
}

function Notice({
  title,
  children,
  action,
  alert = false,
  icon,
}: {
  title: string
  children: ReactNode
  action: ReactNode
  alert?: boolean
  icon: ReactNode
}) {
  return (
    <section role="alert" aria-label={title} className="flex flex-col gap-4 rounded-lg border bg-card px-6 py-5">
      <div className="flex items-start gap-3">
        {icon}
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold text-foreground">{title}</p>
          <p className={cn("text-sm text-muted-foreground", alert && "text-foreground")}>{children}</p>
        </div>
      </div>
      {action}
    </section>
  )
}

function RunError({ error, onReload, onRetry }: { error: ApiError; onReload: () => void; onRetry: () => void }) {
  if (error.status === 409) {
    return (
      <Notice
        title="An evaluation is already running"
        icon={<Loader2Icon aria-hidden className="mt-0.5 size-5 shrink-0 animate-spin text-muted-foreground" />}
        action={
          <Button type="button" size="sm" variant="outline" onClick={onReload} className="self-start">
            <RotateCwIcon data-icon="inline-start" aria-hidden />
            Load latest results
          </Button>
        }
      >
        Wait for it to finish, then load the latest results.
      </Notice>
    )
  }
  const unreachable = error.status === 0
  return (
    <Notice
      title={unreachable ? "Can't reach the backend" : "The evaluation didn't finish"}
      icon={
        unreachable ? (
          <UnplugIcon aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
        ) : (
          <CircleAlertIcon aria-hidden className="mt-0.5 size-5 shrink-0 text-fail" />
        )
      }
      action={
        <Button type="button" size="sm" variant="outline" onClick={onRetry} className="self-start">
          <RotateCwIcon data-icon="inline-start" aria-hidden />
          Retry
        </Button>
      }
    >
      {unreachable ? (
        <>
          Start it with <code className="font-mono">npm run dev</code>, then try again.
        </>
      ) : (
        error.detail
      )}
    </Notice>
  )
}

/** The Evaluation view: the latest score, the per-question results, and a run that streams in. */
export function EvalView() {
  const { latest, run, start, reload } = useEval()
  const running = run.status === "running"
  const results = latest.status === "success" ? latest.summary : null
  const runRef = useRef<HTMLButtonElement>(null)

  // The error card unmounts once its action is taken, which would drop keyboard focus on <body>.
  // Focus moves to the Run button first, which stays mounted.
  const afterAction = (action: () => void) => () => {
    runRef.current?.focus()
    action()
  }

  return (
    <section className="flex max-w-4xl flex-col gap-8 px-8 pt-10 pb-12">
      <header className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="flex max-w-prose flex-col gap-2">
          <h2 className="text-2xl font-bold tracking-tight text-balance">Evaluation</h2>
          <p className="text-reading text-muted-foreground">
            Twenty fixed questions measure how often answers are correct and cite the right lines,
            including questions the record can’t answer.
          </p>
        </div>
        <RunButton ref={runRef} running={running} onRun={start} />
      </header>

      {/* Always mounted, so the first announcement isn't lost. */}
      <p aria-live="polite" className="sr-only">
        {liveMessage(latest, run)}
      </p>

      {run.status === "error" && <RunError error={run.error} onReload={afterAction(reload)} onRetry={afterAction(start)} />}

      {running ? (
        <>
          <RunProgress items={run.items} total={results?.total ?? EVAL_QUESTION_COUNT} />
          {run.items.length > 0 && (
            <EvalTable
              items={run.items}
              pending={Math.max((results?.total ?? EVAL_QUESTION_COUNT) - run.items.length, 0)}
            />
          )}
        </>
      ) : (
        <>
          {latest.status === "loading" && <ScoreHeaderSkeleton />}
          {latest.status === "empty" && (
            <section className="flex max-w-prose flex-col gap-1 rounded-lg border bg-card px-6 py-6">
              <h3 className="text-lg font-semibold">No evaluation has been run yet</h3>
              <p className="text-sm text-muted-foreground">
                Run evaluation asks all twenty questions and checks each answer and its cited lines. It takes
                about a minute.
              </p>
            </section>
          )}
          {latest.status === "error" && (
            <Notice
              alert
              title={latest.error.status === 0 ? "Can't reach the backend" : "Couldn't load the results"}
              icon={
                latest.error.status === 0 ? (
                  <UnplugIcon aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
                ) : (
                  <CircleAlertIcon aria-hidden className="mt-0.5 size-5 shrink-0 text-fail" />
                )
              }
              action={
                <Button type="button" size="sm" variant="outline" onClick={afterAction(reload)} className="self-start">
                  <RotateCwIcon data-icon="inline-start" aria-hidden />
                  Retry
                </Button>
              }
            >
              {latest.error.status === 0 ? (
                <>
                  Start it with <code className="font-mono">npm run dev</code>, then try again.
                </>
              ) : (
                latest.error.detail
              )}
            </Notice>
          )}
          {results && (
            <>
              <ScoreHeader summary={results} />
              <EvalTable items={results.items} />
            </>
          )}
        </>
      )}
    </section>
  )
}
