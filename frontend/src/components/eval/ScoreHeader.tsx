import type { ReactNode } from "react"

import type { EvalItemResult, EvalSummary } from "@/lib/api"
import { cn } from "@/lib/utils"

/** 0.8125 → "81.25%", 0.85 → "85%", 1 → "100%". */
function percent(rate: number): string {
  return `${+(rate * 100).toFixed(2)}%`
}

/**
 * One cell per question: green for correct, brick for wrong, hollow for not run yet. The numbers
 * beside it carry the meaning, so the strip is decoration for the eye only.
 */
function TallyStrip({ items, total }: { items: EvalItemResult[]; total: number }) {
  const cells = Math.max(total, items.length)
  return (
    <div aria-hidden className="flex gap-0.5">
      {Array.from({ length: cells }, (_, i) => {
        const item = items[i]
        return (
          <span
            key={i}
            className={cn(
              "h-2.5 flex-1 rounded-[1px] border",
              !item && "border-border bg-transparent",
              item?.correct && "border-success bg-success",
              item && !item.correct && "border-fail bg-fail",
            )}
          />
        )
      })}
    </div>
  )
}

/** While a run is in progress: how far it is, and how it is going. */
export function RunProgress({ items, total }: { items: EvalItemResult[]; total: number }) {
  const done = items.length
  const correct = items.filter((item) => item.correct).length
  return (
    <section aria-label="Evaluation progress" className="flex flex-col gap-5 rounded-lg border bg-card p-6">
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <p className="font-mono text-6xl leading-none font-bold tracking-tight tabular-nums">
          {done}
          <span className="text-muted-foreground"> / {total}</span>
        </p>
        <p className="text-reading text-muted-foreground">
          questions run
          {done > 0 && (
            <>
              , <span className="font-mono tabular-nums">{correct}</span> correct so far
            </>
          )}
        </p>
      </div>
      <TallyStrip items={items} total={total} />
      <p className="text-sm text-muted-foreground">
        The score replaces the previous one when the last question is done.
      </p>
    </section>
  )
}

function Metric({
  label,
  value,
  count,
  basis,
  basisLabel,
  hint,
}: {
  label: string
  value: string
  count: number
  basis: number
  basisLabel: string
  hint: string
}) {
  return (
    <div className="flex flex-col gap-1 p-5">
      <h4 className="text-sm font-semibold">{label}</h4>
      <p className="font-mono text-3xl font-bold tracking-tight tabular-nums">{value}</p>
      <p className="text-sm">
        <span className="font-mono tabular-nums">{count}</span> over{" "}
        <span className="font-mono tabular-nums">{basis}</span> {basisLabel}
      </p>
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  )
}

const MODEL_ROLES: { key: string; label: string }[] = [
  { key: "generate", label: "Answers" },
  { key: "embed", label: "Embeddings" },
  { key: "rerank", label: "Reranking" },
]

function MetaRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

/** The committed result: overall score, the three accuracies with their denominators, and how it was run. */
export function ScoreHeader({ summary }: { summary: EvalSummary }) {
  const { items } = summary
  const inRecord = items.filter((item) => item.expected_found).length
  const notFound = items.length - inRecord
  const correct = items.filter((item) => item.correct).length
  const answerOk = items.filter((item) => item.expected_found && item.answer_ok).length
  const citationOk = items.filter((item) => item.expected_found && item.citation_ok).length
  const notFoundOk = items.filter((item) => !item.expected_found && item.correct).length

  const models = MODEL_ROLES.map(({ key, label }) => ({ label, id: summary.models[key] })).filter(
    (model) => model.id,
  )
  const runAt = new Date(summary.run_at)

  return (
    <section aria-label="Evaluation score" className="overflow-hidden rounded-lg border bg-card">
      <div className="flex flex-col gap-5 p-6">
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
          <p className="font-mono text-6xl leading-none font-bold tracking-tight tabular-nums">
            {percent(summary.overall)}
          </p>
          <p className="text-reading">
            <span className="font-mono font-semibold tabular-nums">{correct}</span> of{" "}
            <span className="font-mono font-semibold tabular-nums">{summary.total}</span> questions correct
          </p>
        </div>
        <TallyStrip items={items} total={summary.total} />
      </div>

      <div className="grid grid-cols-1 divide-y border-t sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <Metric
          label="Answer accuracy"
          value={percent(summary.answer_accuracy)}
          count={answerOk}
          basis={inRecord}
          basisLabel="in-record"
          hint="Right answer, where the record has one."
        />
        <Metric
          label="Citation accuracy"
          value={percent(summary.citation_accuracy)}
          count={citationOk}
          basis={inRecord}
          basisLabel="in-record"
          hint="Cites the lines the answer comes from."
        />
        <Metric
          label="Not-found accuracy"
          value={percent(summary.not_found_accuracy)}
          count={notFoundOk}
          basis={notFound}
          basisLabel="not-found"
          hint="Says “Not found in the record” when it isn’t."
        />
      </div>

      <div className="flex flex-col gap-3 border-t bg-muted/50 px-6 py-4 text-xs">
        <dl className="flex flex-col gap-1">
          <MetaRow label="Run">
            <time dateTime={summary.run_at} className="font-mono tabular-nums">
              {runAt.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short" })}
            </time>
          </MetaRow>
          {models.length > 0 && (
            <MetaRow label="Models">
              <ul className="flex flex-col gap-0.5">
                {models.map((model) => (
                  <li key={model.label}>
                    <span className="text-muted-foreground">{model.label}</span>{" "}
                    <span className="font-mono">{model.id}</span>
                  </li>
                ))}
              </ul>
            </MetaRow>
          )}
          <MetaRow label="Not-found threshold">
            <span className="font-mono tabular-nums">{summary.threshold}</span>
          </MetaRow>
        </dl>
        <p className="max-w-prose text-muted-foreground">
          The threshold was calibrated on these same {summary.total} questions, so the score is likely higher
          than it would be on new ones.
        </p>
      </div>
    </section>
  )
}

/** Placeholder while the latest results load. */
export function ScoreHeaderSkeleton() {
  return (
    <div
      aria-hidden
      className="flex h-56 animate-pulse flex-col gap-4 rounded-lg border bg-card p-6"
    >
      <div className="h-14 w-40 rounded-md bg-muted" />
      <div className="h-2.5 w-full rounded-md bg-muted" />
    </div>
  )
}
