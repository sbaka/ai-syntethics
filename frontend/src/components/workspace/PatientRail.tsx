import { CalendarDaysIcon, ChevronDownIcon, ChevronRightIcon, UserRoundIcon } from "lucide-react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { SidebarGroup, SidebarGroupLabel, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar"
import { Skeleton } from "@/components/ui/skeleton"
import { LoadError } from "@/components/workspace/LoadError"
import { PatientAvatar } from "@/components/workspace/PatientAvatar"
import type { Patient, VisitSummary } from "@/lib/api"
import { formatDate } from "@/lib/record"
import type { RequestState } from "@/lib/use-request"

export function PatientRail({
  activeId,
  patient,
  patients,
  visits,
  onSelectPatient,
  onOpenVisit,
  openVisitId,
}: {
  activeId: string
  patient?: Patient
  patients: { id: string; name: string }[]
  visits: RequestState<VisitSummary[]> & { retry(): void }
  onSelectPatient(id: string): void
  onOpenVisit(id: string): void
  openVisitId: string | null
}) {
  const count = visits.status === "success" ? visits.data.length : null

  return (
    <>
      <SidebarGroup className="gap-2 px-3 pb-4">
        <SidebarGroupLabel className="text-sidebar-muted-foreground">Current patient</SidebarGroupLabel>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg" aria-label="Switch patient" className="gap-2.5 border border-sidebar-border bg-sidebar-accent">
                  {patient ? <PatientAvatar name={patient.name} className="size-8" /> : <UserRoundIcon aria-hidden className="mx-2" />}
                  <span className="min-w-0 flex-1 truncate font-semibold">{patient?.name ?? "Sample patient"}</span>
                  <ChevronDownIcon aria-hidden className="text-sidebar-muted-foreground" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent sideOffset={6} className="p-1.5">
                <DropdownMenuLabel>Patient records</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={activeId} onValueChange={onSelectPatient}>
                  {patients.map(({ id, name }) => (
                    <DropdownMenuRadioItem key={id} value={id} className="min-h-10 px-2">
                      <span className="truncate">{name}</span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>

        {patient && (
          <section aria-label="Patient profile" className="space-y-3 px-2 pt-2">
            {patient.dob && (
              <p className="text-xs text-sidebar-muted-foreground">
                Born <time dateTime={patient.dob} className="ml-1 font-medium text-sidebar-foreground">{formatDate(patient.dob)}</time>
              </p>
            )}
            {patient.problems.length > 0 && (
              <div className="space-y-2">
                <h2 className="text-xs font-semibold text-sidebar-muted-foreground">Recorded conditions</h2>
                <ul className="flex flex-col gap-1 text-sm">
                  {patient.problems.map((problem) => (
                    <li key={problem} className="flex items-center gap-2.5">
                      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-sidebar-muted-foreground" />
                      {problem}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}
      </SidebarGroup>

      <SidebarGroup className="border-t border-sidebar-border px-3 py-3">
        <nav aria-label="Sessions">
          <SidebarGroupLabel asChild className="justify-between text-sidebar-muted-foreground">
            <h2>Sessions {count !== null && <span className="font-mono tabular-nums">{count}</span>}</h2>
          </SidebarGroupLabel>
          {visits.status === "error" ? (
            <LoadError tone="panel" error={visits.error} onRetry={visits.retry} className="px-2 py-3" />
          ) : visits.status !== "success" ? (
            <div className="space-y-2 px-2 py-1" aria-busy="true">
              <Skeleton className="h-9 bg-sidebar-accent" /><Skeleton className="h-9 bg-sidebar-accent" />
            </div>
          ) : visits.data.length === 0 ? (
            <p className="px-2 py-3 text-sm text-sidebar-muted-foreground">Saved demo recordings appear here.</p>
          ) : (
            <SidebarMenu>
              {visits.data.map((visit) => {
                const selected = openVisitId === visit.id
                return (
                  <SidebarMenuItem key={visit.id}>
                    <SidebarMenuButton
                      type="button"
                      size="lg"
                      isActive={selected}
                      aria-current={selected ? "true" : undefined}
                      className="clinical-session-link h-auto min-h-12 gap-2.5 px-2 py-2"
                      onClick={() => onOpenVisit(visit.id)}
                    >
                      <span className="clinical-session-icon grid size-8 shrink-0 place-items-center rounded-md bg-sidebar-accent text-sidebar-muted-foreground">
                        <CalendarDaysIcon aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1 text-left">
                        <span className="block truncate font-semibold">{visit.visit_type}</span>
                        <time dateTime={visit.date} className="clinical-session-meta block text-xs text-sidebar-muted-foreground">{formatDate(visit.date)}</time>
                      </span>
                      <ChevronRightIcon aria-hidden className="clinical-session-meta size-3! text-sidebar-muted-foreground" />
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          )}
        </nav>
      </SidebarGroup>
    </>
  )
}
