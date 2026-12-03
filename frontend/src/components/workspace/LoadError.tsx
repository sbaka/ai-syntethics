import { RotateCwIcon, UnplugIcon } from "lucide-react"

import type { ApiError } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * The calm "couldn't load" block used by the rail and the transcript pane.
 * Status 0 means the request never reached the server.
 */
export function LoadError({
  error,
  onRetry,
  tone = "paper",
  className,
}: {
  error: ApiError
  onRetry: () => void
  tone?: "paper" | "panel"
  className?: string
}) {
  const unreachable = error.status === 0
  const panel = tone === "panel"
  return (
    <div role="alert" className={cn("flex flex-col items-start gap-3", className)}>
      <UnplugIcon
        aria-hidden
        className={cn("size-5", panel ? "text-sidebar-muted-foreground" : "text-muted-foreground")}
      />
      <div className="flex flex-col gap-1">
        <p className="text-sm font-semibold">
          {unreachable ? "Can't reach the backend" : "Couldn't load the record"}
        </p>
        <p className={cn("text-xs", panel ? "text-sidebar-muted-foreground" : "text-muted-foreground")}>
          {unreachable ? (
            <>
              Start it with <code className="font-mono">npm run dev</code>, then try again.
            </>
          ) : (
            error.detail
          )}
        </p>
      </div>
      <Button
        size="sm"
        variant="outline"
        onClick={onRetry}
        className={cn(
          panel &&
            "border-sidebar-border bg-transparent text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground",
        )}
      >
        <RotateCwIcon data-icon="inline-start" aria-hidden />
        Retry
      </Button>
    </div>
  )
}
