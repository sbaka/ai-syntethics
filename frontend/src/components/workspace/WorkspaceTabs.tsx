import type { ReactNode } from "react"
import { ListChecksIcon } from "lucide-react"

import { AiMessageIcon, GenerateDocumentIcon } from "@/components/ui/ai-icons"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export type WorkspaceTab = "ask" | "note" | "eval"

const TABS = [
  { value: "ask", label: "AI assistant", icon: AiMessageIcon },
  { value: "note", label: "Draft note", icon: GenerateDocumentIcon },
  { value: "eval", label: "Evaluation", icon: ListChecksIcon },
] as const

/** The centre pane: Ask | Draft note | Evaluation. Each view renders inside its tab panel. */
export function WorkspaceTabs({
  value,
  onValueChange,
  ask,
  note,
  evaluation,
}: {
  value: WorkspaceTab
  onValueChange: (tab: WorkspaceTab) => void
  ask: ReactNode
  note: ReactNode
  evaluation: ReactNode
}) {
  return (
    <Tabs
      value={value}
      onValueChange={(next) => onValueChange(next as WorkspaceTab)}
      className="h-full min-h-0 gap-0 bg-background"
    >
      <TabsList
        variant="line"
        aria-label="Workspace"
        className="panel-tabs w-full shrink-0 justify-start gap-2.5 border-b px-3 min-[380px]:gap-4 min-[380px]:px-4 sm:gap-6 sm:px-7"
      >
        {TABS.map(({ value: tab, label, icon: Icon }) => (
          <TabsTrigger
            key={tab}
            value={tab}
            className="workspace-tab"
          >
            <Icon aria-hidden className="max-[359px]:hidden" />
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="ask" className="min-h-0 overflow-hidden">
        {ask}
      </TabsContent>
      <TabsContent value="note" className="min-h-0 overflow-y-auto">
        {note}
      </TabsContent>
      <TabsContent value="eval" className="min-h-0 overflow-y-auto">
        {evaluation}
      </TabsContent>
    </Tabs>
  )
}
