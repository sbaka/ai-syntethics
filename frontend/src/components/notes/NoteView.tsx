import { Suspense, lazy, useEffect, useId, useRef, useState, type FormEvent, type ReactNode, type Ref } from "react"
import {
  CheckIcon,
  CircleAlertIcon,
  CopyIcon,
  DownloadIcon,
  FilePenLineIcon,
  Loader2Icon,
  PencilLineIcon,
  RotateCcwIcon,
  RotateCwIcon,
  UnplugIcon,
} from "lucide-react"
import { toast } from "sonner"

import { SoapSection } from "@/components/notes/SoapSection"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import type { ApiError, VisitSummary } from "@/lib/api"
import { SOAP_SECTIONS, isEmptyNote, noteFileName, withDraftLine } from "@/lib/note-markdown"
import { newestFirst, visitLabel } from "@/lib/record"
import type { RequestState } from "@/lib/use-request"
import { cn } from "@/lib/utils"
import { noteTranscriptId, useNote, type NoteResult, type NoteSource } from "@/state/note"
import { PASTED_TRANSCRIPT_ID, useSelection } from "@/state/selection"

// Plate and the Markdown parser are most of the editor's weight; they load the first time Edit is used.
const NoteEditor = lazy(() => import("@/components/notes/NoteEditor").then((m) => ({ default: m.NoteEditor })))

/** "Visit 5 · Follow-up · 2026-03-18": names the source in the note header and the export. */
function visitSourceLabel(visit: VisitSummary): string {
  return `${visitLabel(visit.id)} · ${visit.visit_type} · ${visit.date}`
}

function statementCounts(result: Extract<NoteResult, { status: "success" }>) {
  const all = SOAP_SECTIONS.flatMap(({ key }) => result.response.note[key])
  return { total: all.length, unsupported: all.filter((s) => !s.supported).length }
}

/** What the polite live region says. Errors announce themselves through their role="alert" card. */
function liveMessage(result: NoteResult): string {
  if (result.status === "loading") return "Drafting the note…"
  if (result.status !== "success") return ""
  const { total, unsupported } = statementCounts(result)
  if (total === 0) return "Draft ready, with no statements"
  const tail = unsupported > 0 ? `, ${unsupported} without a source line` : ""
  return `Draft ready, ${total} ${total === 1 ? "statement" : "statements"}${tail}`
}

/** The Draft note view: pick a visit or paste a transcript, draft a SOAP note, review, edit, export. */
export function NoteView({ visits }: { visits: RequestState<VisitSummary[]> }) {
  const note = useNote()
  const { visitId: railVisitId, setVisit } = useSelection()
  const { result, source } = note
  const busy = result.status === "loading"
  const visitList = visits.status === "success" ? newestFirst(visits.data) : []
  // An export announcement belongs to the note it was made for; a new result silences it.
  const [announced, setAnnounced] = useState<{ result: NoteResult; message: string } | null>(null)
  const actionMessage = announced?.result === result ? announced.message : ""

  // The visit to draft from: the one picked here, else the one open in the transcript pane.
  const railStored =
    railVisitId && railVisitId !== PASTED_TRANSCRIPT_ID && visitList.some((v) => v.id === railVisitId)
      ? railVisitId
      : null
  const chosenVisitId = note.visitId ?? railStored ?? visitList[0]?.id ?? null
  const chosenVisit = visitList.find((v) => v.id === chosenVisitId) ?? null

  const selectRef = useRef<HTMLSelectElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  // The Generate button and the error card's Retry disable or unmount once a request starts;
  // focus moves to the source control, which stays focusable (read-only, not disabled).
  const keepFocus = () => (source === "visit" ? selectRef.current : textareaRef.current)?.focus()

  const generate = () => {
    if (source === "visit") {
      if (!chosenVisit) return
      note.generate({ visit_id: chosenVisit.id }, visitSourceLabel(chosenVisit))
    } else {
      note.generate({ transcript: note.pasteText }, null)
    }
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    keepFocus()
    generate()
  }

  const onRetry = () => {
    keepFocus()
    note.retry()
  }

  const canGenerate = !busy && (source === "visit" ? chosenVisit !== null : note.pasteText.trim() !== "")

  return (
    <section className="flex max-w-3xl flex-col gap-8 px-10 pt-10 pb-12">
      <header className="flex max-w-prose flex-col gap-2">
        <h2 className="text-2xl font-bold tracking-tight text-balance">Draft a SOAP note</h2>
        <p className="text-reading text-muted-foreground">
          Draft a note from a visit in the record or from a pasted transcript. Every statement cites its
          transcript lines; rest on one to light them.
        </p>
      </header>

      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <SourcePicker
          value={source}
          busy={busy}
          onChange={(next) => {
            note.setSource(next)
            // The pane follows the source: back to the chosen visit when switching to it.
            if (next === "visit" && chosenVisitId) setVisit(chosenVisitId)
          }}
        />

        {source === "visit" ? (
          <VisitField
            ref={selectRef}
            visits={visits}
            visitList={visitList}
            value={chosenVisitId}
            busy={busy}
            onChange={(id) => {
              note.setVisitId(id)
              setVisit(id)
            }}
          />
        ) : (
          <PasteField ref={textareaRef} value={note.pasteText} busy={busy} onChange={note.setPasteText} />
        )}

        <div className="flex items-center justify-between gap-4">
          <p className="text-xs text-muted-foreground">
            {source === "visit"
              ? "The note is drafted from the visit's numbered transcript."
              : "Pasted text isn't saved to the record."}
          </p>
          <Button type="submit" disabled={!canGenerate}>
            {busy ? (
              <Loader2Icon data-icon="inline-start" aria-hidden className="animate-spin" />
            ) : (
              <FilePenLineIcon data-icon="inline-start" aria-hidden />
            )}
            Generate draft
          </Button>
        </div>
      </form>

      {/* Always mounted, so the first "Drafting the note…" is announced too. */}
      <p aria-live="polite" className="sr-only">
        {actionMessage || liveMessage(result)}
      </p>

      {result.status !== "idle" && (
        <NoteResultView result={result} onRetry={onRetry} onAnnounce={(message) => setAnnounced({ result, message })} />
      )}
    </section>
  )
}

const SOURCES: { value: NoteSource; label: string }[] = [
  { value: "visit", label: "Visit in the record" },
  { value: "paste", label: "Pasted transcript" },
]

/** Two radio options drawn as a segmented control; arrow keys move between them. */
function SourcePicker({
  value,
  busy,
  onChange,
}: {
  value: NoteSource
  busy: boolean
  onChange: (source: NoteSource) => void
}) {
  const name = useId()
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-semibold">Source</legend>
      <div className="inline-flex w-fit rounded-md border border-input bg-card p-0.5">
        {SOURCES.map((option) => (
          <label
            key={option.value}
            className={cn(
              "relative cursor-pointer rounded-sm px-3 py-1 text-sm text-muted-foreground transition-colors duration-(--duration-micro) hover:text-foreground",
              "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
              value === option.value && "bg-secondary font-semibold text-secondary-foreground hover:text-secondary-foreground",
              busy && "cursor-progress",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              aria-disabled={busy || undefined}
              onChange={() => {
                if (!busy) onChange(option.value)
              }}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function VisitField({
  ref,
  visits,
  visitList,
  value,
  busy,
  onChange,
}: {
  ref: Ref<HTMLSelectElement>
  visits: RequestState<VisitSummary[]>
  visitList: VisitSummary[]
  value: string | null
  busy: boolean
  onChange: (id: string) => void
}) {
  const id = useId()
  const unavailable = visits.status !== "success" || visitList.length === 0
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        Visit
      </label>
      <select
        id={id}
        ref={ref}
        value={value ?? ""}
        disabled={unavailable}
        // Not disabled while drafting, so keyboard focus stays here; changes are ignored instead.
        aria-disabled={busy || undefined}
        onChange={(event) => {
          if (!busy) onChange(event.target.value)
        }}
        className="h-9 w-full max-w-md rounded-md border border-input bg-card px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-progress aria-disabled:bg-muted aria-disabled:text-muted-foreground"
      >
        {visits.status === "loading" && <option value="">Loading visits…</option>}
        {visits.status === "error" && <option value="">Visits couldn't load</option>}
        {visitList.map((visit) => (
          <option key={visit.id} value={visit.id}>
            {visitSourceLabel(visit)} · {visit.clinician}
          </option>
        ))}
      </select>
    </div>
  )
}

function PasteField({
  ref,
  value,
  busy,
  onChange,
}: {
  ref: Ref<HTMLTextAreaElement>
  value: string
  busy: boolean
  onChange: (text: string) => void
}) {
  const id = useId()
  const hintId = useId()
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        Transcript text
      </label>
      <Textarea
        id={id}
        ref={ref}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        readOnly={busy}
        aria-disabled={busy || undefined}
        aria-describedby={hintId}
        rows={8}
        spellCheck={false}
        placeholder={"Clinician: What brings you in today?\nPatient: This cough won't go away."}
        className="max-h-80 min-h-40 resize-y rounded-md border-input bg-card px-3 py-2.5 text-reading md:text-reading focus-visible:ring-2 aria-disabled:cursor-progress aria-disabled:bg-muted aria-disabled:text-muted-foreground"
      />
      <p id={hintId} className="text-xs text-muted-foreground">
        One turn per line. Lines that start with a speaker, like “Clinician:”, keep it; other lines are
        marked Unknown.
      </p>
    </div>
  )
}

/** DRAFT plaque plus its field: one label, read as "DRAFT: needs clinician review". */
export function DraftPlaque() {
  return (
    <span className="inline-flex shrink-0 items-stretch overflow-hidden rounded-xs">
      <Badge variant="draft" className="rounded-none">
        Draft
      </Badge>
      <span className="sr-only">: </span>
      <span className="inline-flex h-6 items-center bg-draft-muted px-2 text-xs font-semibold text-draft-muted-foreground">
        needs clinician review
      </span>
    </span>
  )
}

function NoteResultView({
  result,
  onRetry,
  onAnnounce,
}: {
  result: Exclude<NoteResult, { status: "idle" }>
  onRetry: () => void
  onAnnounce: (message: string) => void
}) {
  const note = useNote()
  const title = result.origin.label ?? "Pasted transcript"
  const editButtonRef = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef(false)
  // "Copied" belongs to the note it was copied from; a new result shows "Copy as Markdown" again.
  const [copiedFrom, setCopiedFrom] = useState<NoteResult | null>(null)
  const copied = copiedFrom === result
  const copiedTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (!note.editing && returnFocus.current) {
      returnFocus.current = false
      editButtonRef.current?.focus()
    }
  }, [note.editing])
  useEffect(() => () => window.clearTimeout(copiedTimer.current), [])

  const success = result.status === "success" ? result : null
  const empty = success ? isEmptyNote(success.response.note) : false
  const edited = note.editedMarkdown !== null
  const exportMarkdown = () => withDraftLine(note.editedMarkdown ?? success?.markdown ?? "")
  const fileName = noteFileName(success?.response.visit_id ?? null)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(exportMarkdown())
      setCopiedFrom(result)
      onAnnounce("Copied the note as Markdown")
      window.clearTimeout(copiedTimer.current)
      copiedTimer.current = window.setTimeout(() => setCopiedFrom(null), 2000)
    } catch {
      toast.error("Couldn't copy the note", {
        description: "The browser blocked clipboard access. Download the .md file instead.",
      })
    }
  }

  const download = () => {
    const url = URL.createObjectURL(new Blob([exportMarkdown()], { type: "text/markdown;charset=utf-8" }))
    const link = document.createElement("a")
    link.href = url
    link.download = fileName
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
    onAnnounce(`Downloaded ${fileName}`)
  }

  let meta: ReactNode = null
  if (result.status === "loading") meta = "Drafting…"
  if (result.status === "error") meta = "No draft"
  if (success) {
    const { total, unsupported } = statementCounts(success)
    meta = (
      <>
        <span className="font-mono tabular-nums">{total}</span> {total === 1 ? "statement" : "statements"}
        {unsupported > 0 && (
          <span className="text-unsupported">
            {" "}
            · <span className="font-mono tabular-nums">{unsupported}</span> without a source line
          </span>
        )}
        {edited && " · Edited"}
      </>
    )
  }

  const actions =
    success && !empty ? (
      <div className="flex flex-wrap items-center gap-2">
        {note.editing ? (
          <Button
            type="button"
            size="sm"
            onClick={() => {
              returnFocus.current = true
              note.setEditing(false)
            }}
          >
            <CheckIcon data-icon="inline-start" aria-hidden />
            Done editing
          </Button>
        ) : (
          <Button ref={editButtonRef} type="button" size="sm" variant="outline" onClick={() => note.setEditing(true)}>
            <PencilLineIcon data-icon="inline-start" aria-hidden />
            Edit
          </Button>
        )}
        <Button type="button" size="sm" variant="outline" onClick={copy}>
          {copied ? <CheckIcon data-icon="inline-start" aria-hidden /> : <CopyIcon data-icon="inline-start" aria-hidden />}
          {copied ? "Copied" : "Copy as Markdown"}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={download}>
          <DownloadIcon data-icon="inline-start" aria-hidden />
          Download .md
        </Button>
      </div>
    ) : null

  return (
    <div className="flex flex-col gap-4" aria-busy={result.status === "loading" || undefined}>
      {/* Sticky, so the DRAFT label stays in view however far the note scrolls. */}
      <header className="sticky top-0 z-10 -mx-10 flex flex-col gap-3 border-b bg-background px-10 pt-4 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <DraftPlaque />
          {/* Record data is synthetic; a pasted transcript is the clinician's own text. */}
          {success?.response.visit_id && <Badge variant="synthetic">Synthetic data</Badge>}
        </div>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="flex min-w-0 flex-col">
            <h3 className="text-lg font-semibold text-balance">{title}</h3>
            <p className="text-xs text-muted-foreground">{meta}</p>
          </div>
          {actions}
        </div>
      </header>

      {result.status === "loading" && <NoteLoading />}
      {result.status === "error" && <NoteError error={result.error} onRetry={onRetry} />}
      {success && empty && <EmptyNote onRetry={onRetry} />}

      {success && !empty && note.editing && (
        <Suspense fallback={<EditorLoading />}>
        <NoteEditor
          markdown={note.editedMarkdown ?? success.markdown}
          onMarkdownChange={note.setEditedMarkdown}
          label={`Draft note, ${title}`}
          header={
            <p className="border-b px-6 py-2 text-xs text-muted-foreground">
              Markers like <code className="font-mono text-cite-foreground">[L13-15]</code> point to transcript
              lines. If the DRAFT line is removed, it goes back on top when you copy or download.
            </p>
          }
        />
        </Suspense>
      )}

      {success && !empty && !note.editing && (
        <>
          {edited && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-secondary px-4 py-2.5 text-sm text-secondary-foreground">
              <p>Copy and Download use your edited Markdown. The statements below are the original draft.</p>
              <Button type="button" size="sm" variant="ghost" onClick={() => note.setEditedMarkdown(null)}>
                <RotateCcwIcon data-icon="inline-start" aria-hidden />
                Discard edits
              </Button>
            </div>
          )}
          {SOAP_SECTIONS.map(({ key, title: sectionTitle }) => (
            <SoapSection
              key={key}
              title={sectionTitle}
              statements={success.response.note[key]}
              transcriptId={noteTranscriptId(success.response)}
            />
          ))}
        </>
      )}
    </div>
  )
}

/** Shaped like the note: four section cards with statement lines and their line tags. */
function NoteLoading() {
  return (
    <div className="flex flex-col gap-4" aria-hidden>
      {SOAP_SECTIONS.map(({ key, title }, i) => (
        <div key={key} className="flex flex-col gap-3 rounded-lg border bg-card px-6 pt-5 pb-5">
          <p className="text-lg font-semibold text-muted-foreground">{title}</p>
          {Array.from({ length: i === 3 ? 3 : 2 }, (_, j) => (
            <div key={j} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
              <Skeleton className="h-3.5" style={{ width: `${[88, 64, 76][j]}%` }} />
              <Skeleton className="h-5 w-14 rounded-xs" />
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

/** The editor's frame while Plate loads: a toolbar band over text lines. */
function EditorLoading() {
  return (
    <div className="flex flex-col overflow-hidden rounded-lg border bg-card" aria-hidden>
      <div className="flex h-10 items-center gap-1 border-b px-2">
        {Array.from({ length: 7 }, (_, i) => (
          <Skeleton key={i} className="size-7 rounded-md" />
        ))}
      </div>
      <div className="flex min-h-96 flex-col gap-3 px-6 pt-5">
        {[72, 40, 88, 80, 64, 30, 84].map((width, i) => (
          <Skeleton key={i} className="h-3.5" style={{ width: `${width}%` }} />
        ))}
      </div>
    </div>
  )
}

/** A draft with nothing in any section: calm, not an error. */
function EmptyNote({ onRetry }: { onRetry: () => void }) {
  return (
    <section aria-label="Draft note" className="flex flex-col gap-4 rounded-lg border bg-card px-6 py-5">
      <div className="flex items-start gap-3">
        <span aria-hidden className="mt-1.5 size-3 shrink-0 rounded-full border-2 border-muted-foreground" />
        <div className="flex flex-col gap-1">
          <p className="text-reading font-semibold text-foreground">No statements in this draft</p>
          <p className="text-sm text-muted-foreground">
            Nothing in the transcript could be written up as subjective, objective, assessment or plan, so
            there is nothing to cite. Check that the source is a visit conversation, then draft again.
          </p>
        </div>
      </div>
      <Button type="button" size="sm" variant="outline" onClick={onRetry} className="self-start">
        <RotateCwIcon data-icon="inline-start" aria-hidden />
        Draft again
      </Button>
    </section>
  )
}

/** A failed request: status 0 (backend not running) is calm; anything else shows the server's message. */
function NoteError({ error, onRetry }: { error: ApiError; onRetry: () => void }) {
  const unreachable = error.status === 0
  return (
    <section role="alert" aria-label="Draft note" className="flex flex-col gap-4 rounded-lg border bg-card px-6 py-5">
      <div className="flex items-start gap-3">
        {unreachable ? (
          <UnplugIcon aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
        ) : (
          <CircleAlertIcon aria-hidden className="mt-0.5 size-5 shrink-0 text-fail" />
        )}
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold text-foreground">
            {unreachable ? "Can't reach the backend" : "Couldn't draft the note"}
          </p>
          <p className="text-sm text-muted-foreground">
            {unreachable ? (
              <>
                Start it with <code className="font-mono">npm run dev</code>, then try again.
              </>
            ) : (
              error.detail
            )}
          </p>
        </div>
      </div>
      <Button type="button" size="sm" variant="outline" onClick={onRetry} className="self-start">
        <RotateCwIcon data-icon="inline-start" aria-hidden />
        Retry
      </Button>
    </section>
  )
}
