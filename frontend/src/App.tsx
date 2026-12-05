import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { SidebarProvider } from "@/components/ui/sidebar"
import { ClinicalShell } from "@/components/workspace/ClinicalShell"
import { RegisterClientDialog } from "@/components/workspace/DemoDialogs"
import { PatientDirectory, type DirectoryEntry } from "@/components/workspace/PatientDirectory"
import { PatientWorkspace } from "@/components/workspace/PatientWorkspace"
import type { Patient, Visit } from "@/lib/api"
import { DEMO_PATIENTS } from "@/lib/demo-patients"
import { NO_DEMO_VISITS, SAMPLE_CLIENT, readDemoRecords, saveDemoRecords, type DemoRecords } from "@/lib/demo-record"
import { navigate, patientHref, usePatientRoute } from "@/lib/patient-route"
import { loadPatient, loadVisits, newestFirst } from "@/lib/record"
import { useRequest } from "@/lib/use-request"
import { AskProvider } from "@/state/ask"
import { EvalProvider } from "@/state/eval"
import { NoteProvider } from "@/state/note"
import { SelectionProvider } from "@/state/selection"

export default function App() {
  const [records, setRecords] = useState(readDemoRecords)
  const [registerOpen, setRegisterOpen] = useState(false)
  const registerTrigger = useRef<HTMLElement | null>(null)
  const sample = useRequest("patient", loadPatient)
  const sampleVisits = useRequest("visits", loadVisits)
  const route = usePatientRoute()

  const entries: DirectoryEntry[] = DEMO_PATIENTS.map(({ patient, visits }) => ({
    id: patient.id,
    patient,
    visits: newestFirst([...(records.sessions[patient.id] ?? NO_DEMO_VISITS), ...visits]),
    visitsKnown: true,
  }))
  entries.push(...records.clients.map((patient) => ({
    id: patient.id,
    patient,
    visits: newestFirst(records.sessions[patient.id] ?? NO_DEMO_VISITS),
    visitsKnown: true,
  })))
  const builtInVisits = newestFirst([
    ...(records.sessions[SAMPLE_CLIENT] ?? NO_DEMO_VISITS),
    ...(sampleVisits.status === "success" ? sampleVisits.data : []),
  ])
  if (sample.status === "success") {
    entries.push({
      id: SAMPLE_CLIENT,
      patient: sample.data,
      visits: builtInVisits,
      visitsKnown: sampleVisits.status === "success",
    })
  }
  entries.sort((a, b) => a.patient.name.localeCompare(b.patient.name))

  const selected = entries.find((entry) => entry.id === route.id)
  const activeId = route.id === SAMPLE_CLIENT || selected ? route.id : null
  const [lastOpenedId, setLastOpenedId] = useState<string | null>(null)
  if (activeId !== null && activeId !== lastOpenedId) setLastOpenedId(activeId)
  // Keep the most recent record's chat and draft mounted when the directory is open.
  const retainedId = activeId ?? lastOpenedId
  const includeSample = retainedId === SAMPLE_CLIENT
  const fixture = DEMO_PATIENTS.find(({ patient }) => patient.id === retainedId)
  const savedVisits = records.sessions[retainedId ?? ""] ?? NO_DEMO_VISITS
  const demoVisits = useMemo(() => fixture ? [...savedVisits, ...fixture.visits] : savedVisits, [fixture, savedVisits])
  const patient = selected
    ? { status: "success" as const, data: selected.patient, retry: sample.retry }
    : sample
  const visits = includeSample && sampleVisits.status !== "success" && demoVisits.length === 0
    ? sampleVisits
    : { status: "success" as const, data: includeSample ? builtInVisits : (selected?.visits ?? []), retry: sampleVisits.retry }

  const previousView = useRef(activeId)
  useEffect(() => {
    if (previousView.current === activeId) return
    previousView.current = activeId
    document.getElementById("view-heading")?.focus({ preventScroll: true })
  }, [activeId])

  function updateRecords(next: DemoRecords) {
    setRecords(next)
    try {
      saveDemoRecords(next)
    } catch {
      toast.info("Browser storage is unavailable. Changes are kept in this tab until it reloads.")
    }
  }

  function register(patient: Patient) {
    updateRecords({ ...records, clients: [...records.clients, patient] })
    setRegisterOpen(false)
    navigate(patientHref(patient.id))
    toast.success("Patient registered")
  }

  function saveVisit(visit: Visit) {
    if (!activeId) return
    updateRecords({
      ...records,
      sessions: { ...records.sessions, [activeId]: [visit, ...savedVisits] },
    })
  }

  return (
    <SidebarProvider
      defaultOpen={!document.cookie.split("; ").includes("sidebar_state=false")}
      className="clinical-shell h-dvh min-h-0! overflow-hidden"
    >
      <EvalProvider>
        <SelectionProvider key={retainedId}>
          <AskProvider includeSample={includeSample} demoVisits={demoVisits}>
            <NoteProvider demoVisits={demoVisits}>
              {activeId ? (
                <PatientWorkspace
                  key={activeId + ":" + (route.visitId ?? "")}
                  activeId={activeId}
                  includeSample={includeSample}
                  demoVisits={demoVisits}
                  nextSessionNumber={savedVisits.length + 1}
                  suggestedQuestions={fixture?.questions}
                  patient={patient}
                  visits={visits}
                  patients={entries.map((entry) => ({ id: entry.id, name: entry.patient.name }))}
                  tab={route.tab}
                  requestedVisitId={route.visitId}
                  onSaveVisit={saveVisit}
                />
              ) : (
                <ClinicalShell page="directory" breadcrumb={<span className="truncate font-semibold">Patient directory</span>} tools={<Badge variant="synthetic">Synthetic data</Badge>}>
                  <PatientDirectory
                    entries={entries}
                    loading={sample.status === "loading"}
                    sessionLoading={sampleVisits.status === "loading"}
                    recordMissing={route.id !== null}
                    error={sample.status === "error" ? sample.error : sampleVisits.status === "error" ? sampleVisits.error : undefined}
                    retry={() => {
                      if (sample.status === "error") sample.retry()
                      if (sampleVisits.status === "error") sampleVisits.retry()
                    }}
                    onRegister={() => {
                      registerTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
                      setRegisterOpen(true)
                    }}
                  />
                </ClinicalShell>
              )}
            </NoteProvider>
          </AskProvider>
        </SelectionProvider>
      </EvalProvider>
      <RegisterClientDialog
        open={registerOpen}
        onOpenChange={setRegisterOpen}
        onSave={register}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          const target = registerTrigger.current?.isConnected ? registerTrigger.current : document.getElementById("view-heading")
          target?.focus({ preventScroll: true })
        }}
      />
    </SidebarProvider>
  )
}
