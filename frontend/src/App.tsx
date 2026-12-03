import { useEffect, useState, useSyncExternalStore } from "react"

import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable"
import { PatientRail } from "@/components/workspace/PatientRail"
import { SafetyFooter } from "@/components/workspace/SafetyFooter"
import { TranscriptPane } from "@/components/workspace/TranscriptPane"
import { ViewIntro, WorkspaceTabs, type WorkspaceTab } from "@/components/workspace/WorkspaceTabs"
import { loadPatient, loadVisits, newestFirst } from "@/lib/record"
import { useRequest } from "@/lib/use-request"
import { SelectionProvider, useSelection } from "@/state/selection"

export default function App() {
  return (
    <SelectionProvider>
      <Workspace />
    </SelectionProvider>
  )
}

const WIDE_QUERY = "(min-width: 1024px)"

function useIsWide(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia(WIDE_QUERY)
      query.addEventListener("change", notify)
      return () => query.removeEventListener("change", notify)
    },
    () => window.matchMedia(WIDE_QUERY).matches,
  )
}

function Workspace() {
  const patient = useRequest("patient", loadPatient)
  const visits = useRequest("visits", loadVisits)
  const { visitId, setVisit } = useSelection()
  const [tab, setTab] = useState<WorkspaceTab>("ask")
  const wide = useIsWide()

  // Open the most recent visit once the visit list arrives.
  const newestId = visits.status === "success" ? newestFirst(visits.data)[0]?.id : undefined
  useEffect(() => {
    if (visitId === null && newestId) setVisit(newestId)
  }, [visitId, newestId, setVisit])

  return (
    <div className="grid h-svh grid-cols-[15rem_minmax(0,1fr)] grid-rows-[minmax(0,1fr)_auto]">
      <PatientRail patient={patient} visits={visits} />

      <ResizablePanelGroup key={wide ? "wide" : "narrow"} orientation={wide ? "horizontal" : "vertical"} className="min-h-0">
        <ResizablePanel id="centre" defaultSize={wide ? "56" : "50"} minSize={wide ? 380 : 200}>
          <WorkspaceTabs
            value={tab}
            onValueChange={setTab}
            ask={
              <ViewIntro title="Ask about the record">
                <p>
                  Ask a question about this patient’s visits. Each answer quotes the transcript lines it rests
                  on, and those lines light up in the transcript. When the visits don’t say, the answer is
                  “Not found in the record”.
                </p>
              </ViewIntro>
            }
            note={
              <ViewIntro title="Draft a SOAP note">
                <p>
                  Draft a note from a visit in the record or from a pasted transcript. Each statement links to
                  its source lines, and every note is labelled DRAFT: needs clinician review.
                </p>
              </ViewIntro>
            }
            evaluation={
              <ViewIntro title="Evaluation">
                <p>
                  Twenty fixed questions measure how often answers are correct and cite the right lines,
                  including questions the record can’t answer.
                </p>
              </ViewIntro>
            }
          />
        </ResizablePanel>
        <ResizableHandle />
        <ResizablePanel id="transcript" defaultSize={wide ? "44" : "50"} minSize={wide ? 340 : 200}>
          <TranscriptPane
            emptyMessage={
              visits.status === "error" || patient.status === "error"
                ? "Transcripts appear here once the record loads."
                : undefined
            }
          />
        </ResizablePanel>
      </ResizablePanelGroup>

      <div className="col-span-2">
        <SafetyFooter />
      </div>
    </div>
  )
}
