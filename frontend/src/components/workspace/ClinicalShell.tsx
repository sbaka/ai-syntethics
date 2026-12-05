import type { ReactNode } from "react"
import { ListChecksIcon, UsersRoundIcon } from "lucide-react"

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar"
import { SAMPLE_CLIENT } from "@/lib/demo-record"
import { PATIENTS_HREF, patientHref } from "@/lib/patient-route"

export function ClinicalShell({
  page,
  sidebar,
  breadcrumb,
  tools,
  children,
}: {
  page: "directory" | "record" | "evaluation"
  sidebar?: ReactNode
  breadcrumb: ReactNode
  tools?: ReactNode
  children: ReactNode
}) {
  const { setOpenMobile } = useSidebar()
  const closeMobile = () => setOpenMobile(false)

  return (
    <>
      <Sidebar collapsible="icon" className="clinical-sidebar border-sidebar-border">
        <SidebarHeader className="h-[3.875rem] justify-center border-b border-sidebar-border px-3 group-data-[collapsible=icon]:px-2">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton asChild size="lg" tooltip="Clinical Notes home" className="gap-2.5 px-1.5 group-data-[collapsible=icon]:justify-center">
                <a href={PATIENTS_HREF} onClick={closeMobile} aria-label="Clinical Notes home">
                  <img src="/app-icon.png" alt="" width={32} height={32} className="shrink-0" />
                  <span className="text-base font-bold tracking-tight group-data-[collapsible=icon]:hidden">Clinical Notes</span>
                </a>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup className="px-3 py-3 group-data-[collapsible=icon]:px-2">
            <nav aria-label="Workspace navigation">
              <SidebarMenu className="gap-1">
                <SidebarMenuItem>
                  <SidebarMenuButton asChild isActive={page !== "evaluation"} tooltip="Patients" className="clinical-nav-link h-10 gap-2.5 px-2.5">
                    <a href={PATIENTS_HREF} onClick={closeMobile} aria-current={page === "directory" ? "page" : undefined}>
                      <UsersRoundIcon aria-hidden /> <span>Patients</span>
                    </a>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild isActive={page === "evaluation"} tooltip="Evaluation" className="clinical-nav-link h-10 gap-2.5 px-2.5">
                    <a href={patientHref(SAMPLE_CLIENT, "eval")} onClick={closeMobile} aria-current={page === "evaluation" ? "page" : undefined}>
                      <ListChecksIcon aria-hidden /> <span>Evaluation</span>
                    </a>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </nav>
          </SidebarGroup>
          {sidebar && <div className="border-t border-sidebar-border group-data-[collapsible=icon]:hidden">{sidebar}</div>}
        </SidebarContent>
      </Sidebar>

      <SidebarInset className="min-h-0 min-w-0">
        <header className="flex min-h-[3.875rem] shrink-0 items-center justify-between gap-2 border-b bg-card px-3 sm:gap-4 sm:px-5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
            <SidebarTrigger aria-label="Toggle navigation" className="size-10 text-muted-foreground" />
            <span className="h-5 w-px shrink-0 bg-border" aria-hidden />
            {breadcrumb}
          </div>
          {tools && <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">{tools}</div>}
        </header>
        {children}
      </SidebarInset>
    </>
  )
}
