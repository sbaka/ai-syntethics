import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import { AudioLinesIcon, ChevronRightIcon, FileTextIcon, PanelRightIcon, UserRoundIcon } from "lucide-react"
import { toast } from "sonner"

import { AskView } from "@/components/ask/AskView"
import { EvalView } from "@/components/eval/EvalView"
import { NoteView } from "@/components/notes/NoteView"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable"
import { useSidebar } from "@/components/ui/sidebar"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ClientOverview } from "@/components/workspace/ClientOverview"
import { ClinicalShell } from "@/components/workspace/ClinicalShell"
import { RecordSessionDialog } from "@/components/workspace/DemoDialogs"
import { PatientRail } from "@/components/workspace/PatientRail"
import { TranscriptPane } from "@/components/workspace/TranscriptPane"
import { WorkspaceTabs, type WorkspaceTab } from "@/components/workspace/WorkspaceTabs"
import { clientAssistant, type AskResponse, type Patient, type Visit, type VisitSummary } from "@/lib/api"
import type { SuggestedQuestion } from "@/lib/demo-patients"
import { MAX_DEMO_SESSIONS } from "@/lib/demo-record"
import { navigate, PATIENTS_HREF, patientHref } from "@/lib/patient-route"
import { type RequestState, useRequest } from "@/lib/use-request"
import { useSelection } from "@/state/selection"

const DESKTOP_QUERY = "(min-width: 1140px)"
const overviewCache = new Map<string, AskResponse>()

function subscribeToDesktop(notify: () => void) {
  const query = window.matchMedia(DESKTOP_QUERY)
  query.addEventListener("change", notify)
  return () => query.removeEventListener("change", notify)
}

function isDesktop() {
  return window.matchMedia(DESKTOP_QUERY).matches
}

type DetailTab = "overview" | "transcript"
type Modal = "details" | "record" | null
type Loaded<T> = RequestState<T> & { retry(): void }

export function PatientWorkspace({
  activeId,
  includeSample,
  demoVisits,
  nextSessionNumber,
  suggestedQuestions,
  patient,
  visits,
  patients,
  tab,
  requestedVisitId,
  onSaveVisit,
}: {
  activeId: string
  includeSample: boolean
  demoVisits: Visit[]
  nextSessionNumber: number
  suggestedQuestions?: SuggestedQuestion[]
  patient: Loaded<Patient>
  visits: Loaded<VisitSummary[]>
  patients: { id: string; name: string }[]
  tab: WorkspaceTab
  requestedVisitId?: string
  onSaveVisit(visit: Visit): void
}) {
  const activePatient = patient.status === "success" ? patient.data : undefined
  const clientName = activePatient?.name
  const sessionCount = visits.status === "success" ? visits.data.length : 0
  const latest = visits.status === "success" ? visits.data[0] : undefined
  const linkedVisit = visits.status === "success" && visits.data.some((visit) => visit.id === requestedVisitId)
    ? requestedVisitId
    : undefined
  const loadOverview = useCallback(
    () => clientAssistant({ include_sample: includeSample, demo_visits: demoVisits }),
    [includeSample, demoVisits],
  )
  const overviewKey = latest ? [activeId, demoVisits[0]?.id ?? ""].join(":") : null
  const overview = useRequest(overviewKey, loadOverview, overviewCache)

  const [detailTab, setDetailTab] = useState<DetailTab>(requestedVisitId ? "transcript" : "overview")
  const [modal, setModal] = useState<Modal>(() => requestedVisitId && !isDesktop() ? "details" : null)
  const focusOrigin = useRef<HTMLElement | null>(null)
  const desktop = useSyncExternalStore(subscribeToDesktop, isDesktop)
  const { setOpenMobile } = useSidebar()
  const { visitId, setVisit, highlightKey } = useSelection()
  const previousHighlight = useRef(highlightKey)

  const openModal = useCallback((next: Modal) => {
    const active = document.activeElement
    if (active instanceof HTMLElement && !active.closest('[role="dialog"]')) {
      focusOrigin.current = active
    }
    setModal(next)
  }, [])

  const showTranscript = useCallback(() => {
    setDetailTab("transcript")
    if (!desktop) openModal("details")
  }, [desktop, openModal])

  useEffect(() => {
    if (linkedVisit) setVisit(linkedVisit)
  }, [linkedVisit, setVisit])

  useEffect(() => {
    if (visitId === null && latest) setVisit(linkedVisit ?? latest.id)
  }, [visitId, latest, linkedVisit, setVisit])

  useEffect(() => {
    if (previousHighlight.current === highlightKey) return
    previousHighlight.current = highlightKey
    showTranscript()
  }, [highlightKey, showTranscript])

  function openVisit(id: string) {
    setOpenMobile(false)
    setVisit(id)
    showTranscript()
  }

  function restoreFocus(event: Event) {
    event.preventDefault()
    if (!document.querySelector('[data-state="open"][role="dialog"]')) {
      const target = focusOrigin.current?.isConnected ? focusOrigin.current : document.getElementById("view-heading")
      target?.focus()
    }
  }

  function saveVisit(visit: Visit) {
    if (demoVisits.length >= MAX_DEMO_SESSIONS) return
    onSaveVisit(visit)
    setModal(null)
    openVisit(visit.id)
    toast.success("Demo session saved")
  }

  const sidebar = (
    <PatientRail
      activeId={activeId}
      patient={activePatient}
      patients={patients}
      visits={visits}
      onSelectPatient={(id) => {
        setOpenMobile(false)
        navigate(patientHref(id))
      }}
      onOpenVisit={openVisit}
      openVisitId={detailTab === "transcript" ? visitId : null}
    />
  )

  const panel = (
    <DetailsPanel
      value={detailTab}
      onValueChange={setDetailTab}
      overview={<ClientOverview patient={patient} overview={overview} sessionCount={sessionCount} latest={latest} onOpenVisit={openVisit} />}
      transcript={<TranscriptPane demoVisits={demoVisits} emptyMessage={latest ? undefined : "Saved session transcripts appear here."} />}
    />
  )

  const workspace = (
    <WorkspaceTabs
      value={tab}
      onValueChange={(next) => navigate(patientHref(activeId, next, requestedVisitId))}
      ask={<AskView clientName={clientName} sample={includeSample} suggestedQuestions={suggestedQuestions} hasSessions={Boolean(latest)} onRecord={() => openModal("record")} />}
      note={<NoteView visits={visits} />}
      evaluation={<EvalView />}
    />
  )

  return (
    <ClinicalShell
      page={tab === "eval" ? "evaluation" : "record"}
      sidebar={sidebar}
      breadcrumb={(
        <div className="flex min-w-0 items-center gap-2 whitespace-nowrap">
          <a href={PATIENTS_HREF} className="hidden text-muted-foreground hover:text-primary hover:underline sm:inline">Patients</a>
          <ChevronRightIcon aria-hidden className="hidden size-3.5 text-muted-foreground sm:inline" />
          <div className="flex min-w-0 flex-col items-start gap-0.5 sm:flex-row sm:items-center sm:gap-2.5">
            <h1 id="view-heading" tabIndex={-1} className="max-w-full truncate font-bold">{clientName ?? "Sample patient"}</h1>
            <Badge variant="synthetic">
              <span className="sm:hidden">Synthetic</span>
              <span className="hidden sm:inline">Synthetic data</span>
            </Badge>
          </div>
        </div>
      )}
      tools={(
        <>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-10 min-[1140px]:hidden"
            aria-label="Patient overview"
            title="Patient overview"
            onClick={() => {
              setDetailTab("overview")
              openModal("details")
            }}
          >
            <PanelRightIcon aria-hidden />
          </Button>
          <Button
            type="button"
            className="gap-2 px-3 md:px-4"
            aria-label="Record session"
            onClick={() => openModal("record")}
            disabled={!clientName || demoVisits.length >= MAX_DEMO_SESSIONS}
            title={demoVisits.length >= MAX_DEMO_SESSIONS ? "Demo session limit reached" : undefined}
          >
            <AudioLinesIcon aria-hidden />
            <span>Record<span className="hidden sm:inline"> session</span></span>
          </Button>
        </>
      )}
    >
      {desktop ? (
        <div className="min-h-0 min-w-0 flex-1">
          <ResizablePanelGroup orientation="horizontal" className="min-h-0 min-w-0">
            <ResizablePanel id="workspace" minSize={420}>
              {workspace}
            </ResizablePanel>
            <ResizableHandle withHandle aria-label="Resize patient details" className="workspace-resize-handle z-10" />
            <ResizablePanel id="client-details" defaultSize="31%" minSize={300} maxSize="47%">
              <aside aria-label="Patient details" className="h-full min-h-0 min-w-0 bg-card">{panel}</aside>
            </ResizablePanel>
          </ResizablePanelGroup>
        </div>
      ) : <div className="min-h-0 min-w-0 flex-1">{workspace}</div>}

      {!desktop && (
        <Dialog open={modal === "details"} onOpenChange={(open) => { if (!open) setModal(null) }}>
          <DialogContent onCloseAutoFocus={restoreFocus} className="flex h-[min(44rem,calc(100dvh-2rem))] flex-col gap-0 overflow-hidden p-0">
            <DialogTitle className="flex items-center gap-2 border-b px-5 py-5 text-lg">
              <UserRoundIcon aria-hidden className="size-4 text-primary" /> {clientName ?? "Patient details"}
            </DialogTitle>
            <DialogDescription className="sr-only">Read the patient overview or open the session transcript.</DialogDescription>
            <div className="min-h-0 flex-1">{panel}</div>
          </DialogContent>
        </Dialog>
      )}

      <RecordSessionDialog open={modal === "record"} onOpenChange={(open) => { if (!open) setModal(null) }} onSave={saveVisit} clientName={clientName ?? "this patient"} sessionNumber={nextSessionNumber} onCloseAutoFocus={restoreFocus} />
    </ClinicalShell>
  )
}

function DetailsPanel({
  value,
  onValueChange,
  overview,
  transcript,
}: {
  value: DetailTab
  onValueChange(value: DetailTab): void
  overview: ReactNode
  transcript: ReactNode
}) {
  return (
    <Tabs value={value} onValueChange={(next) => onValueChange(next as DetailTab)} className="h-full min-h-0 gap-0">
      <TabsList aria-label="Patient details" variant="line" className="panel-tabs w-full shrink-0 justify-start gap-5 border-b px-5">
        <TabsTrigger value="overview" className="workspace-tab">
          <UserRoundIcon aria-hidden /> Overview
        </TabsTrigger>
        <TabsTrigger value="transcript" className="workspace-tab">
          <FileTextIcon aria-hidden /> Transcript
        </TabsTrigger>
      </TabsList>
      <TabsContent value="overview" className="min-h-0 overflow-y-auto">{overview}</TabsContent>
      <TabsContent value="transcript" className="min-h-0 overflow-hidden">{transcript}</TabsContent>
    </Tabs>
  )
}
