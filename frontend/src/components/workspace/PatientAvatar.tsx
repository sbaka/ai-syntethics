import { cn } from "@/lib/utils"

export function PatientAvatar({ name, className }: { name: string; className?: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()
  return (
    <span
      aria-hidden
      className={cn("grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-sm font-bold text-secondary-foreground", className)}
    >
      {initials}
    </span>
  )
}
