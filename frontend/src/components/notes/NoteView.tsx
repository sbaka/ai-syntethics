import {
  Component,
  Suspense,
  lazy,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentType,
  type FormEvent,
  type ReactNode,
  type Ref,
} from "react"
import {
  CheckIcon,
  CircleAlertIcon,
  CopyIcon,
  DownloadIcon,
  Loader2Icon,
  PencilLineIcon,
  RotateCcwIcon,
  RotateCwIcon,
  UnplugIcon,
} from "lucide-react"
import { toast } from "sonner"

import type { NoteEditor as NoteEditorComponent } from "@/components/notes/NoteEditor"
import { SoapSection } from "@/components/notes/SoapSection"
import { GenerateDocumentIcon } from "@/components/ui/ai-icons"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import type { ApiError, VisitSummary } from "@/lib/api"
import { SOAP_SECTIONS, exportMarkdown, isEmptyNote, noteFileName } from "@/lib/note-markdown"
import { newestFirst, visitLabel } from "@/lib/record"
import type { RequestState } from "@/lib/use-request"
import { cn } from "@/lib/utils"
import { noteTranscriptId, useNote, type NoteDraft, type NoteRequestState, type NoteSource } from "@/state/note"
import { PASTED_TRANSCRIPT_ID, useSelection } from "@/state/selection"

type NoteEditorType = ComponentType<Parameters<typeof NoteEditorComponent>[0]>

/**
 * Plate and the Markdown parser are most of the editor's weight; they load the first time Edit is
 * used. `lazy` remembers a failed load, so a retry needs a fresh lazy component.
 */
function loadNoteEditor(): NoteEditorType {
  return lazy(() => import("@/components/notes/NoteEditor").then((m) => ({ default: m.NoteEditor })))
}

/** "Visit 5 · Follow-up · 2026-03-18": names the source in the note header and the export. */
function visitSourceLabel(visit: VisitSummary): string {
  return `${visitLabel(visit.id)} · ${visit.visit_type} · ${visit.date}`
}

function statementCounts(draft: NoteDraft) {
  const all = SOAP_SECTIONS.flatMap(({ key }) => draft.response.note[key])
  return { total: all.length, unsupported: all.filter((s) => !s.supported).length }
}

/** What the polite live region says. Errors announce themselves through their role="alert" card. */
function liveMessage(draft: NoteDraft | null, request: NoteRequestState): string {
  if (request.status === "loading") return "Drafting the note…"
  if (request.status === "error" || !draft) return ""
  const { total, unsupported } = statementCounts(draft)
  if (total === 0) return "Draft ready, with no statements"
  const tail = unsupported > 0 ? `, ${unsupported} without a source line` : ""
  return `Draft ready, ${total} ${total === 1 ? "statement" : "statements"}${tail}`
}

type Pending = "generate" | "retry"

/** The Draft note view: pick a visit or paste a transcript, draft a SOAP note, review, edit, export. */
export function NoteView({ visits }: { visits: RequestState<VisitSummary[]> }) {
  const note = useNote()
  const { visitId: railVisitId, setVisit } = useSelection()
  const { draft, request, source } = note
  const busy = request.status === "loading"
  const visitList = visits.status === "success" ? newestFirst(visits.data) : []
  // An export announcement belongs to the note it was made for; a new draft silences it.
  const [announced, setAnnounced] = useState<{ draft: NoteDraft | null; message: string } | null>(null)
  const actionMessage = announced?.draft === draft ? announced.message : ""
  // Set while the clinician is asked whether a new draft may replace their edits.
  const [confirming, setConfirming] = useState<Pending | null>(null)

  // The visit to draft from: the one picked here, else the one open in the transcript pane.
  const railStored =
    railVisitId && railVisitId !== PASTED_TRANSCRIPT_ID && visitList.some((v) => v.id === railVisitId)
      ? railVisitId
      : null
  const chosenVisitId = note.visitId ?? railStored ?? visitList[0]?.id ?? null
  const chosenVisit = visitList.find((v) => v.id === chosenVisitId) ?? null

  const selectRef = useRef<HTMLSelectElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const generateRef = useRef<HTMLButtonElement>(null)
  // The Generate button and the error card's Retry disable or unmount once a request starts;
  // focus moves to the source control, which stays focusable (read-only, not disabled).
  const keepFocus = () => (source === "visit" ? selectRef.current : textareaRef.current)?.focus()

  const run = (pending: Pending) => {
    keepFocus()
    if (pending === "retry") {
      note.retry()
    } else if (source === "visit") {
      if (chosenVisit) note.generate({ visit_id: chosenVisit.id }, visitSourceLabel(chosenVisit))
    } else {
      note.generate({ transcript: note.pasteText }, null)
    }
  }

  // A new draft replaces the clinician's edits, so ask first when there are any.
  const startDraft = (pending: Pending) => {
    if (note.editedMarkdown !== null) setConfirming(pending)
    else run(pending)
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    startDraft("generate")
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
          <Button ref={generateRef} type="submit" disabled={!canGenerate || confirming !== null}>
            {busy ? (
              <Loader2Icon data-icon="inline-start" aria-hidden className="animate-spin" />
            ) : (
              <GenerateDocumentIcon data-icon="inline-start" />
            )}
            Generate draft
          </Button>
        </div>

        {confirming && (
          <ReplaceEditsConfirm
            onReplace={() => {
              const pending = confirming
              setConfirming(null)
              run(pending)
            }}
            onCancel={() => {
              setConfirming(null)
              // Back to where the clinician started: Generate, or the note's Retry if that's gone.
              window.requestAnimationFrame(() => generateRef.current?.focus())
            }}
          />
        )}
      </form>

      {/* Always mounted, so the first "Drafting the note…" is announced too. */}
      <p aria-live="polite" className="sr-only">
        {actionMessage || liveMessage(draft, request)}
      </p>

      {(draft || request.status !== "idle") && (
        <NoteResultView
          draft={draft}
          request={request}
          onRetry={() => startDraft("retry")}
          onAnnounce={(message) => setAnnounced({ draft, message })}
        />
      )}
    </section>
  )
}

/**
 * Asked before a new draft replaces edited Markdown. Inline, beside the button that asked, rather
 * than a modal: the clinician can still read the note while deciding.
 */
function ReplaceEditsConfirm({ onReplace, onCancel }: { onReplace: () => void; onCancel: () => void }) {
  const messageId = useId()
  const replaceRef = useRef<HTMLButtonElement>(null)
  useEffect(() => replaceRef.current?.focus(), [])
  return (
    <div
      role="group"
      aria-labelledby={messageId}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault()
          onCancel()
        }
      }}
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-secondary px-4 py-2.5 text-sm text-secondary-foreground"
    >
      <p id={messageId}>Generating a new draft replaces your edits.</p>
      <div className="flex items-center gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button ref={replaceRef} type="button" size="sm" aria-describedby={messageId} onClick={onReplace}>
          Replace edits
        </Button>
      </div>
    </div>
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
  draft,
  request,
  onRetry,
  onAnnounce,
}: {
  draft: NoteDraft | null
  request: NoteRequestState
  onRetry: () => void
  onAnnounce: (message: string) => void
}) {
  const note = useNote()
  const busy = request.status === "loading"
  const title = (draft ? draft.origin.label : request.status !== "idle" ? request.origin.label : null) ?? "Pasted transcript"
  const editButtonRef = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef(false)
  // "Copied" belongs to the note it was copied from; a new draft shows "Copy as Markdown" again.
  const [copiedFrom, setCopiedFrom] = useState<NoteDraft | null>(null)
  const copied = draft !== null && copiedFrom === draft
  const copiedTimer = useRef<number | undefined>(undefined)
  // A fresh lazy component per attempt: a failed chunk load is cached by the one before it.
  const [editorLoad, setEditorLoad] = useState(() => ({ attempt: 0, Editor: loadNoteEditor() }))

  useEffect(() => {
    if (!note.editing && returnFocus.current) {
      returnFocus.current = false
      editButtonRef.current?.focus()
    }
  }, [note.editing])
  useEffect(() => () => window.clearTimeout(copiedTimer.current), [])

  const empty = draft ? isEmptyNote(draft.response.note) : false
  const edited = note.editedMarkdown !== null
  const synthetic = Boolean(draft?.response.visit_id)
  const markdownOut = () => exportMarkdown(note.editedMarkdown ?? draft?.markdown ?? "", synthetic)
  const fileName = noteFileName(draft?.response.visit_id ?? null)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(markdownOut())
      setCopiedFrom(draft)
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
    const url = URL.createObjectURL(new Blob([markdownOut()], { type: "text/markdown;charset=utf-8" }))
    const link = document.createElement("a")
    link.href = url
    link.download = fileName
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
    onAnnounce(`Downloaded ${fileName}`)
  }

  let meta: ReactNode = busy ? "Drafting…" : "No draft"
  if (draft) {
    const { total, unsupported } = statementCounts(draft)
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
    draft && !empty ? (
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
          // Not while a new draft is on its way: it would replace whatever is typed.
          <Button
            ref={editButtonRef}
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => note.setEditing(true)}
          >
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

  const sections = draft && !empty && (
    <>
      {edited && !note.editing && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-secondary px-4 py-2.5 text-sm text-secondary-foreground">
          <p>Copy and Download use your edited Markdown. The statements below are the original draft.</p>
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => note.setEditedMarkdown(null)}>
            <RotateCcwIcon data-icon="inline-start" aria-hidden />
            Discard edits
          </Button>
        </div>
      )}
      {SOAP_SECTIONS.map(({ key, title: sectionTitle }) => (
        <SoapSection
          key={key}
          title={sectionTitle}
          statements={draft.response.note[key]}
          transcriptId={noteTranscriptId(draft.response)}
        />
      ))}
    </>
  )

  const { Editor } = editorLoad

  return (
    <div className="flex flex-col gap-4" aria-busy={busy || undefined}>
      {/* Sticky, so the DRAFT label stays in view however far the note scrolls. */}
      <header className="sticky top-0 z-10 -mx-10 flex flex-col gap-3 border-b bg-background px-10 pt-4 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <DraftPlaque />
          {/* Record data is synthetic; a pasted transcript is the clinician's own text. */}
          {synthetic && <Badge variant="synthetic">Synthetic data</Badge>}
        </div>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="flex min-w-0 flex-col">
            <h3 className="text-lg font-semibold text-balance">{title}</h3>
            <p className="text-xs text-muted-foreground">{meta}</p>
          </div>
          {actions}
        </div>
      </header>

      {/* A new draft on its way: the current one stays readable until it arrives. */}
      {draft && request.status === "loading" && (
        <p className="flex items-center gap-2 rounded-lg border bg-muted px-4 py-2.5 text-sm text-muted-foreground">
          <Loader2Icon aria-hidden className="size-4 shrink-0 animate-spin" />
          Drafting a new note from {request.origin.label ?? "the pasted transcript"}. This draft stays until
          the new one is ready.
        </p>
      )}
      {request.status === "error" && <NoteError error={request.error} onRetry={onRetry} keptDraft={draft !== null} />}
      {!draft && busy && <NoteLoading />}
      {draft && empty && <EmptyNote onRetry={onRetry} />}

      {draft && !empty && note.editing ? (
        <EditorBoundary
          key={editorLoad.attempt}
          fallback={
            <>
              <EditorLoadError
                onRetry={() => setEditorLoad((prev) => ({ attempt: prev.attempt + 1, Editor: loadNoteEditor() }))}
              />
              {sections}
            </>
          }
        >
          <Suspense fallback={<EditorLoading />}>
            <Editor
              markdown={note.editedMarkdown ?? draft.markdown}
              onMarkdownChange={note.setEditedMarkdown}
              readOnly={busy}
              label={`Draft note, ${title}`}
              header={
                <p className="border-b px-6 py-2 text-xs text-muted-foreground">
                  Markers like <code className="font-mono text-cite-foreground">[L13-15]</code> point to
                  transcript lines. If the DRAFT line is removed, it goes back on top when you copy or download.
                </p>
              }
            />
          </Suspense>
        </EditorBoundary>
      ) : (
        sections
      )}
    </div>
  )
}

/** Catches a failed editor load (a chunk that didn't download), so the rest of the page lives on. */
class EditorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

/** The editor's code didn't load: calm, with Retry; the note stays readable below. */
function EditorLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <section role="alert" aria-label="Editor" className="flex flex-col gap-4 rounded-lg border bg-card px-6 py-5">
      <div className="flex items-start gap-3">
        <UnplugIcon aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold text-foreground">Couldn't load the editor</p>
          <p className="text-sm text-muted-foreground">
            Its code didn't download. Check that the app is still running, then try again. The note below is
            unchanged, and Copy and Download still work.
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

/**
 * A failed request: status 0 (backend not running) is calm; anything else shows the server's message.
 * With `keptDraft`, the previous draft is still shown below and the card says so.
 */
function NoteError({ error, onRetry, keptDraft }: { error: ApiError; onRetry: () => void; keptDraft: boolean }) {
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
            {unreachable ? "Can't reach the backend" : keptDraft ? "Couldn't draft a new note" : "Couldn't draft the note"}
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
          {keptDraft && <p className="text-sm text-muted-foreground">The draft below is unchanged.</p>}
        </div>
      </div>
      <Button type="button" size="sm" variant="outline" onClick={onRetry} className="self-start">
        <RotateCwIcon data-icon="inline-start" aria-hidden />
        Retry
      </Button>
    </section>
  )
}
