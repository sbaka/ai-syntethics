import { useEffect, useState, type FormEvent } from "react"
import { AudioLinesIcon, CircleIcon, MicIcon, SquareIcon, UserRoundPlusIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import type { Patient, Visit } from "@/lib/api"
import { createDemoVisit, DEMO_TURNS, localDate } from "@/lib/demo-record"

interface DialogProps {
  open: boolean
  onOpenChange(open: boolean): void
  onCloseAutoFocus(event: Event): void
}

export function RegisterClientDialog({
  open,
  onOpenChange,
  onCloseAutoFocus,
  onSave,
}: DialogProps & { onSave(client: Patient): void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <div className="space-y-2">
          <div className="action-tile"><UserRoundPlusIcon aria-hidden /></div>
          <DialogTitle>Register a patient</DialogTitle>
          <DialogDescription>Create a synthetic record saved in this browser.</DialogDescription>
        </div>
        {open && <ClientForm onSave={onSave} />}
      </DialogContent>
    </Dialog>
  )
}

function ClientForm({ onSave }: { onSave(client: Patient): void }) {
  const [name, setName] = useState("")
  const [birthDate, setBirthDate] = useState("")
  const [sex, setSex] = useState("")

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim()) return
    onSave({
      id: crypto.randomUUID(),
      name: name.trim(),
      dob: birthDate,
      sex,
      problems: [],
    })
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <label className="grid gap-1.5 font-medium">
        Patient name
        <Input autoComplete="off" placeholder="Synthetic patient name" required maxLength={70} value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1.5 font-medium">
          Date of birth <span className="sr-only">(optional)</span>
          <Input type="date" min="1900-01-01" max={localDate()} value={birthDate} onChange={(event) => setBirthDate(event.target.value)} />
        </label>
        <label className="grid gap-1.5 font-medium">
          Sex <span className="sr-only">(optional)</span>
          <select className="h-10 rounded-lg border border-input bg-card px-2.5 text-sm" value={sex} onChange={(event) => setSex(event.target.value)}>
            <option value="">Unspecified</option>
            <option value="F">Female</option>
            <option value="M">Male</option>
            <option value="X">Other</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <Button type="button" variant="ghost" onClick={() => {
          setName("Jamie Rivera")
          setBirthDate("1989-06-14")
          setSex("X")
        }}>
          Use sample details
        </Button>
        <Button type="submit" disabled={!name.trim()}>Register patient</Button>
      </div>
    </form>
  )
}

export function RecordSessionDialog({
  open,
  onOpenChange,
  onCloseAutoFocus,
  clientName,
  sessionNumber,
  onSave,
}: DialogProps & {
  clientName: string
  sessionNumber: number
  onSave(visit: Visit): void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <div className="space-y-2">
          <div className="action-tile"><MicIcon aria-hidden /></div>
          <DialogTitle>Record a session</DialogTitle>
          <DialogDescription>
            Try a simulated recording for {clientName}. It uses a sample transcript and leaves your microphone off.
          </DialogDescription>
        </div>
        {open && <Recorder onSave={onSave} sessionNumber={sessionNumber} />}
      </DialogContent>
    </Dialog>
  )
}

function Recorder({ onSave, sessionNumber }: { onSave(visit: Visit): void; sessionNumber: number }) {
  const [visitType, setVisitType] = useState("Follow-up")
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [finished, setFinished] = useState(false)
  const recording = startedAt !== null
  const clock = [Math.floor(elapsed / 60), elapsed % 60].map((part) => String(part).padStart(2, "0")).join(":")

  useEffect(() => {
    if (startedAt === null) return
    const tick = window.setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 250)
    return () => window.clearInterval(tick)
  }, [startedAt])

  return (
    <form className="grid gap-4" onSubmit={(event) => {
      event.preventDefault()
      if (finished && visitType.trim()) {
        onSave(createDemoVisit(visitType.trim(), sessionNumber))
      } else if (recording) {
        setStartedAt(null)
        setFinished(true)
      } else if (visitType.trim()) {
        setStartedAt(Date.now())
      }
    }}>
      <label className="grid gap-1.5 font-medium">
        Session title
        <Input required maxLength={65} value={visitType} onChange={(event) => setVisitType(event.target.value)} readOnly={recording} />
      </label>
      {recording && (
        <div className="flex items-center justify-between rounded-xl bg-muted p-3" role="status">
          <span className="flex items-center gap-2 font-medium">
            <CircleIcon aria-hidden className="recording-light size-2 fill-current text-destructive" />
            Simulating recording
          </span>
          <span aria-hidden className="font-mono tabular-nums">{clock}</span>
        </div>
      )}
      {finished && (
        <div className="max-h-40 space-y-2 overflow-y-auto rounded-xl border bg-background p-3 text-sm text-muted-foreground" tabIndex={0} role="region" aria-label="Sample transcript">
          {DEMO_TURNS.map((turn) => (
            <p key={turn.line}><span className="font-semibold text-foreground">{turn.speaker}</span> {turn.text}</p>
          ))}
        </div>
      )}
      <div className="flex justify-end pt-1">
        <Button type="submit" disabled={!visitType.trim()} variant={recording ? "destructive" : "default"}>
          {recording ? <SquareIcon aria-hidden /> : <AudioLinesIcon aria-hidden />}
          {finished ? "Save session" : recording ? "Stop recording" : "Start demo recording"}
        </Button>
      </div>
    </form>
  )
}
