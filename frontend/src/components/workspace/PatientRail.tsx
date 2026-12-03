import type { Patient, VisitSummary } from "@/lib/api"
import type { RequestState } from "@/lib/use-request"
import { ageFrom, newestFirst, visitLabel } from "@/lib/record"
import { useSelection } from "@/state/selection"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { LoadError } from "@/components/workspace/LoadError"
import { cn } from "@/lib/utils"

type Loaded<T> = RequestState<T> & { retry: () => void }

const SEX_LABEL: Record<string, string> = { F: "Female", M: "Male" }

/** The signage panel: patient summary, problem list and the visits list. */
export function PatientRail({ patient, visits }: { patient: Loaded<Patient>; visits: Loaded<VisitSummary[]> }) {
  const failed = patient.status === "error" ? patient : visits.status === "error" ? visits : null

  return (
    <aside
      aria-label="Patient"
      className="flex min-h-0 flex-col overflow-y-auto bg-sidebar text-sidebar-foreground [scrollbar-color:var(--sidebar-border)_transparent]"
    >
      <div className="flex h-14 shrink-0 items-center border-b border-sidebar-border px-5">
        <p className="text-sm font-bold tracking-tight">Clinical Notes</p>
      </div>

      {failed ? (
        <LoadError
          tone="panel"
          error={failed.error}
          onRetry={() => {
            if (patient.status === "error") patient.retry()
            if (visits.status === "error") visits.retry()
          }}
          className="px-5 py-6"
        />
      ) : (
        <>
          <PatientSummary patient={patient} />
          <VisitList visits={visits} />
        </>
      )}
    </aside>
  )
}

function PatientSummary({ patient }: { patient: Loaded<Patient> }) {
  if (patient.status !== "success") {
    return (
      <div aria-busy className="flex flex-col gap-3 px-5 pt-6 pb-5">
        <Skeleton className="h-5 w-20 rounded-xs bg-sidebar-accent" />
        <Skeleton className="h-6 w-36 bg-sidebar-accent" />
        <Skeleton className="h-4 w-44 bg-sidebar-accent" />
        <div className="mt-3 flex flex-col gap-2">
          <Skeleton className="h-4 w-32 bg-sidebar-accent" />
          <Skeleton className="h-4 w-28 bg-sidebar-accent" />
          <Skeleton className="h-4 w-36 bg-sidebar-accent" />
        </div>
      </div>
    )
  }

  const p = patient.data
  return (
    <section aria-labelledby="patient-name" className="flex flex-col gap-5 px-5 pt-6 pb-5">
      <div className="flex flex-col gap-2">
        <Badge variant="synthetic" className="border-sidebar-muted-foreground/50 text-sidebar-muted-foreground">
          Synthetic data
        </Badge>
        <h1 id="patient-name" className="text-xl font-bold tracking-tight text-balance">
          {p.name}
        </h1>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs text-sidebar-muted-foreground">
          <dt>Born</dt>
          <dd className="font-mono tabular-nums text-sidebar-foreground">
            {p.dob} <span className="text-sidebar-muted-foreground">({ageFrom(p.dob)} y)</span>
          </dd>
          <dt>Sex</dt>
          <dd className="text-sidebar-foreground">{SEX_LABEL[p.sex] ?? p.sex}</dd>
          <dt>ID</dt>
          <dd className="font-mono text-sidebar-foreground">{p.id}</dd>
        </dl>
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold">Problems</h2>
        <ul className="flex flex-col gap-1 text-sm">
          {p.problems.map((problem) => (
            <li key={problem} className="flex items-baseline gap-2.5">
              <span aria-hidden className="size-1.5 shrink-0 translate-y-[-0.1em] rounded-[1px] bg-sidebar-muted-foreground" />
              {problem}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function VisitList({ visits }: { visits: Loaded<VisitSummary[]> }) {
  const { visitId, setVisit } = useSelection()

  return (
    <nav aria-labelledby="visits-heading" className="flex flex-col gap-2 border-t border-sidebar-border px-3 pt-5 pb-6">
      <h2 id="visits-heading" className="flex items-baseline justify-between px-2 text-sm font-semibold">
        Visits
        {visits.status === "success" && (
          <span className="font-mono text-xs font-normal text-sidebar-muted-foreground tabular-nums">
            {visits.data.length}
          </span>
        )}
      </h2>

      {visits.status !== "success" ? (
        <div aria-busy className="flex flex-col gap-1">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-[3.25rem] rounded-sm bg-sidebar-accent/70" />
          ))}
        </div>
      ) : visits.data.length === 0 ? (
        <p className="px-2 text-xs text-sidebar-muted-foreground">No visits in the record yet.</p>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {newestFirst(visits.data).map((visit) => {
            const selected = visit.id === visitId
            return (
              <li key={visit.id}>
                <button
                  type="button"
                  aria-current={selected ? "page" : undefined}
                  onClick={() => setVisit(visit.id)}
                  className={cn(
                    "group grid w-full grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-0.5 rounded-sm px-2 py-2 text-left",
                    "transition-colors duration-(--duration-micro) ease-out-quart",
                    "focus-visible:outline-sidebar-ring",
                    selected
                      ? "bg-sidebar-primary text-sidebar-primary-foreground"
                      : "text-sidebar-foreground hover:bg-sidebar-accent",
                  )}
                >
                  <span className="text-sm font-semibold">{visitLabel(visit.id)}</span>
                  <time
                    dateTime={visit.date}
                    className={cn(
                      "justify-self-end font-mono text-xs tabular-nums",
                      selected ? "text-sidebar-primary-foreground" : "text-sidebar-muted-foreground",
                    )}
                  >
                    {visit.date}
                  </time>
                  <span
                    className={cn(
                      "col-span-2 truncate text-xs",
                      selected ? "text-sidebar-primary-foreground/80" : "text-sidebar-muted-foreground",
                    )}
                  >
                    {visit.visit_type} · {visit.clinician}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </nav>
  )
}
