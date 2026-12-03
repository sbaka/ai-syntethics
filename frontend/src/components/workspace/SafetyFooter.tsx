import { Badge } from "@/components/ui/badge"

/** The honest-limits strip. The copy is fixed; do not reword it. */
export function SafetyFooter() {
  return (
    <footer className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t bg-background px-5 py-2 text-xs text-muted-foreground">
      <Badge variant="synthetic">Synthetic data</Badge>
      <span>Drafts require clinician review</span>
      <span aria-hidden>·</span>
      <span>Not covered: access controls, audit logs, HIPAA compliance, review by a real physician.</span>
    </footer>
  )
}
