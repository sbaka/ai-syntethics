import { useRef, useState } from "react"
import { CalendarDaysIcon, ChevronRightIcon, SearchIcon, UserRoundPlusIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { LoadError } from "@/components/workspace/LoadError"
import { PatientAvatar } from "@/components/workspace/PatientAvatar"
import type { ApiError, Patient, VisitSummary } from "@/lib/api"
import { patientHref } from "@/lib/patient-route"
import { formatDate } from "@/lib/record"

export interface DirectoryEntry {
  id: string
  patient: Patient
  visits: VisitSummary[]
  visitsKnown: boolean
}

export function PatientDirectory({
  entries,
  onRegister,
  loading,
  sessionLoading,
  recordMissing,
  error,
  retry,
}: {
  entries: DirectoryEntry[]
  onRegister(): void
  loading: boolean
  sessionLoading: boolean
  recordMissing: boolean
  error?: ApiError
  retry(): void
}) {
  const [query, setQuery] = useState("")
  const searchInput = useRef<HTMLInputElement>(null)
  const search = query.trim().toLocaleLowerCase()
  const results = entries.filter(({ patient }) => patient.name.toLocaleLowerCase().includes(search))
  const recent = entries.flatMap(({ id, patient, visits }) =>
    visits.map((visit) => ({ id, patient, visit })),
  ).sort((a, b) => b.visit.date.localeCompare(a.visit.date)).slice(0, 4)
  const count = entries.length

  return (
    <section className="min-h-0 flex-1 overflow-y-auto" aria-labelledby="view-heading">
      <div className="directory-heading border-b">
        <div className="directory-width flex flex-wrap items-end justify-between gap-x-6 gap-y-4 py-7 sm:py-9">
          <div className="min-w-0">
            <h1 id="view-heading" tabIndex={-1} className="text-[2.4rem] leading-[1.08] font-bold tracking-[-0.037em]">Patients</h1>
            <p className="mt-2 text-sm text-muted-foreground" aria-live="polite">
              {loading ? "Loading patient records…" : count + (count === 1 ? " patient in your directory" : " patients in your directory")}
            </p>
          </div>
          <Button type="button" className="gap-2 px-4" onClick={onRegister}>
            <UserRoundPlusIcon aria-hidden /> Register patient
          </Button>
        </div>
      </div>

      <div className="directory-width space-y-4 pt-6 pb-10 sm:pt-8">
        {recordMissing && (
          <p role="status" className="rounded-lg border bg-card px-4 py-3 text-sm text-muted-foreground">
            That patient record is unavailable. You can open another record below.
          </p>
        )}
        {error && <LoadError error={error} onRetry={retry} className="rounded-lg border bg-card p-4" />}
        <div className="directory-grid">
          <section aria-labelledby="patient-list-heading" className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pb-3.5">
              <h2 id="patient-list-heading" className="text-lg font-bold tracking-tight">Patient records</h2>
              <div className="relative w-full sm:w-58">
                <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  ref={searchInput}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => { if (event.key === "Escape") setQuery("") }}
                  aria-label="Search patients"
                  placeholder="Search by name"
                  className="bg-card pr-10 pl-9"
                />
                {query && (
                  <Button type="button" size="icon" variant="ghost" aria-label="Clear search" className="absolute inset-y-0 right-0 size-10" onClick={() => {
                    setQuery("")
                    searchInput.current?.focus()
                  }}>
                    <XIcon aria-hidden />
                  </Button>
                )}
              </div>
            </div>
            <p className="sr-only" aria-live="polite">
              {search && results.length > 0 ? results.length + (results.length === 1 ? " matching patient" : " matching patients") : ""}
            </p>
            <div className="overflow-hidden rounded-xl border bg-card">
              {results.length > 0 ? (
                <Table className="table-fixed">
                  <TableHeader className="bg-directory-table">
                    <TableRow className="hover:bg-transparent">
                      <TableHead scope="col" className="w-[53%] px-3 font-semibold text-muted-foreground sm:w-[47%] sm:px-4">Name</TableHead>
                      <TableHead scope="col" className="px-2 font-semibold text-muted-foreground">Last session</TableHead>
                      <TableHead scope="col" className="hidden w-20 px-2 text-right font-semibold text-muted-foreground sm:table-cell">Sessions</TableHead>
                      <TableHead scope="col" className="w-8 px-0 sm:w-10"><span className="sr-only">Open record</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {results.map(({ id, patient, visits, visitsKnown }) => {
                      const latest = visits[0]
                      return (
                        <TableRow key={id} className="patient-table-row relative">
                          <TableCell className="px-3 py-3 sm:px-4">
                            <a href={patientHref(id)} className="patient-record-link flex items-center gap-2.5 rounded-lg sm:gap-3">
                              <PatientAvatar name={patient.name} className="size-8 sm:size-10" />
                              <span className="min-w-0">
                                <span className="block truncate font-bold">{patient.name}</span>
                                {patient.dob && (
                                  <time className="block truncate text-xs text-muted-foreground" dateTime={patient.dob}>
                                    Born {formatDate(patient.dob)}
                                  </time>
                                )}
                              </span>
                            </a>
                          </TableCell>
                          <TableCell className="truncate px-2 text-sm text-muted-foreground">
                            {latest ? <time dateTime={latest.date}>{formatDate(latest.date)}</time> : visitsKnown ? "No sessions" : "Unavailable"}
                          </TableCell>
                          <TableCell className="hidden px-2 text-right font-mono text-xs text-muted-foreground sm:table-cell">
                            {visitsKnown ? visits.length : "—"}
                          </TableCell>
                          <TableCell className="px-0"><ChevronRightIcon aria-hidden className="mx-auto size-4 text-primary" /></TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              ) : loading ? (
                <div className="p-4" role="status" aria-label="Loading patients"><Skeleton className="h-10 w-2/3" /></div>
              ) : (
                <div className="space-y-1 p-5">
                  <p role="status" className="font-semibold">{search ? "No matching patients" : "No patient records available"}</p>
                  <p className="text-sm text-muted-foreground">{search ? "Try a different name." : "Register a synthetic patient to start a record."}</p>
                </div>
              )}
            </div>
          </section>

          <section aria-labelledby="recent-sessions-heading" className="min-w-0">
            <div className="flex min-h-10 items-center gap-2 pb-3.5 pt-1.5">
              <h2 id="recent-sessions-heading" className="text-lg font-bold tracking-tight">Recent sessions</h2>
            </div>
            <div className="rounded-xl border bg-activity">
              {recent.length > 0 ? (
                <ul className="divide-y">
                  {recent.map(({ id, patient, visit }) => (
                    <li key={visit.id}>
                      <a
                        className="group flex min-h-16 items-center gap-3 px-3.5 py-3 text-foreground hover:bg-accent focus-visible:-outline-offset-2"
                        href={patientHref(id, "ask", visit.id)}
                        aria-label={patient.name + ", " + visit.visit_type + ", " + formatDate(visit.date)}
                      >
                        <CalendarDaysIcon aria-hidden className="size-4 shrink-0 text-primary" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-bold">{visit.visit_type}</p>
                          <p className="truncate text-xs text-muted-foreground">{patient.name} · <time dateTime={visit.date}>{formatDate(visit.date)}</time></p>
                        </div>
                        <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-primary" />
                      </a>
                    </li>
                  ))}
                </ul>
              ) : sessionLoading || loading ? (
                <div className="p-4" role="status" aria-label="Loading recent sessions"><Skeleton className="h-10 w-3/4" /></div>
              ) : (
                <p className="p-4 text-sm text-muted-foreground">Saved sessions will appear here.</p>
              )}
            </div>
          </section>
        </div>
      </div>
    </section>
  )
}
