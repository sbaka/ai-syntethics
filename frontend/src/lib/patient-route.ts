import { useSyncExternalStore } from "react"

import type { WorkspaceTab } from "@/components/workspace/WorkspaceTabs"

export const PATIENTS_HREF = "#patients"

export function patientHref(id: string, tab: WorkspaceTab = "ask", visitId?: string) {
  const params = new URLSearchParams()
  if (tab !== "ask") params.set("tab", tab)
  if (visitId) params.set("session", visitId)
  return [PATIENTS_HREF, "/", encodeURIComponent(id), params.size ? "?" + params.toString() : ""].join("")
}

export function navigate(href: string) {
  window.location.hash = href.slice(1)
}

function subscribe(notify: () => void) {
  window.addEventListener("hashchange", notify)
  return () => window.removeEventListener("hashchange", notify)
}

function currentHash() {
  return window.location.hash
}

export function usePatientRoute(): { id: string | null; tab: WorkspaceTab; visitId?: string } {
  const hash = useSyncExternalStore(subscribe, currentHash)
  const [route, search] = hash.split("?")
  const match = /^#patients\/([^/]+)$/.exec(route)
  const params = new URLSearchParams(search)
  const tab = params.get("tab")
  let id: string | null = null
  if (match) {
    try {
      id = decodeURIComponent(match[1])
    } catch {
      id = null
    }
  }
  return {
    id,
    tab: tab === "note" || tab === "eval" ? tab : "ask",
    visitId: params.get("session") ?? undefined,
  }
}
