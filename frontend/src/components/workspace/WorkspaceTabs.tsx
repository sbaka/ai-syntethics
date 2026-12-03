import type { ReactNode } from "react"
import type { LucideIcon } from "lucide-react"
import { FileTextIcon, ListChecksIcon, MessageSquareTextIcon } from "lucide-react"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export type WorkspaceTab = "ask" | "note" | "eval"

const TABS: { value: WorkspaceTab; label: string; icon: LucideIcon }[] = [
  { value: "ask", label: "Ask", icon: MessageSquareTextIcon },
  { value: "note", label: "Draft note", icon: FileTextIcon },
  { value: "eval", label: "Evaluation", icon: ListChecksIcon },
]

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
        className="w-full shrink-0 justify-start gap-5 rounded-none border-b px-6 group-data-horizontal/tabs:h-14"
      >
        {TABS.map(({ value: tab, label, icon: Icon }) => (
          <TabsTrigger
            key={tab}
            value={tab}
            className="h-full flex-none rounded-none px-0.5 text-muted-foreground group-data-horizontal/tabs:after:bottom-[-1px] after:bg-primary hover:text-foreground data-active:font-semibold data-active:text-foreground"
          >
            <Icon aria-hidden />
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="ask" className="min-h-0 overflow-y-auto">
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

/** A view's resting state before it has anything to show. */
export function ViewIntro({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex max-w-prose flex-col gap-2 px-10 pt-10 pb-8">
      <h2 className="text-2xl font-bold tracking-tight text-balance">{title}</h2>
      <div className="text-reading text-muted-foreground">{children}</div>
    </section>
  )
}
