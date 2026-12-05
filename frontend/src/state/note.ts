/**
 * Draft note store: the source the clinician picked, the pasted text, the current draft, the edited
 * Markdown, whether the editor is open, and the request in flight.
 *
 * The current draft and the request are separate on purpose: a new request leaves the draft and
 * its edits alone until the new draft arrives, so a failed request never costs the clinician the
 * note they already have.
 *
 * Like the Ask store it lives above the workspace layout, so a tab switch or the wide/narrow
 * layout change (which remounts the panels) loses nothing, and a request in flight still lands.
 */
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react"

import { ApiError, draftNote, type NoteRequest, type NoteResponse, type Visit } from "@/lib/api"
import { noteToMarkdown } from "@/lib/note-markdown"
import { PASTED_TRANSCRIPT_ID, useSelection } from "@/state/selection"

export type NoteSource = "visit" | "paste"

/** What a note was drafted from, kept with it so the header and export can name it. */
export interface NoteOrigin {
  request: NoteRequest
  /** "Visit 5 · Follow-up · 2026-03-18", or null for a pasted transcript. */
  label: string | null
}

/** A generated note. Its identity changes with every new draft. */
export interface NoteDraft {
  origin: NoteOrigin
  response: NoteResponse
  /** The note as generated, in Markdown (`noteToMarkdown`). */
  markdown: string
}

export type NoteRequestState =
  | { status: "idle" }
  | { status: "loading"; origin: NoteOrigin }
  | { status: "error"; origin: NoteOrigin; error: ApiError }

export interface NoteStore {
  source: NoteSource
  setSource(source: NoteSource): void
  /** The visit picked in the source form; null until the clinician picks one. */
  visitId: string | null
  setVisitId(id: string): void
  pasteText: string
  setPasteText(text: string): void
  /** The latest note that arrived; kept while a new one is drafted, and if drafting fails. */
  draft: NoteDraft | null
  /** The last request: in flight, failed, or settled (idle). */
  request: NoteRequestState
  /**
   * Draft a note. Returns false, and does nothing, while a request is in flight or when the
   * request is empty. Callers confirm first when `editedMarkdown` is set: a new draft replaces it.
   */
  generate(request: NoteRequest, label: string | null): boolean
  /** Draft the last request again. */
  retry(): void
  /** The clinician's edited Markdown; null while the generated draft is untouched. */
  editedMarkdown: string | null
  setEditedMarkdown(markdown: string | null): void
  editing: boolean
  setEditing(editing: boolean): void
}

/** One request at a time; not React state, so a double submit in the same tick is refused. */
function createGate() {
  let busy = false
  return {
    enter(): boolean {
      if (busy) return false
      busy = true
      return true
    },
    leave(): void {
      busy = false
    },
  }
}

const NoteContext = createContext<NoteStore | null>(null)

export function NoteProvider({ children, demoVisits }: { children: ReactNode; demoVisits: Visit[] }) {
  const { clearHighlight, setVisit, showTranscript } = useSelection()
  const [source, setSource] = useState<NoteSource>("visit")
  const [visitId, setVisitId] = useState<string | null>(null)
  const [pasteText, setPasteText] = useState("")
  const [draft, setDraft] = useState<NoteDraft | null>(null)
  const [request, setRequest] = useState<NoteRequestState>({ status: "idle" })
  const [editedMarkdown, setEditedMarkdown] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [gate] = useState(createGate)

  const generate = useCallback(
    (req: NoteRequest, label: string | null) => {
      const empty = req.visit_id ? false : !req.transcript?.trim()
      if (empty || !gate.enter()) return false
      const origin: NoteOrigin = { request: req, label }
      setRequest({ status: "loading", origin })
      const demoVisit = demoVisits.find((visit) => visit.id === req.visit_id)
      const body = demoVisit
        ? { transcript: demoVisit.turns.map((turn) => `${turn.speaker}: ${turn.text}`).join("\n") }
        : req
      draftNote(body)
        .then((result) => {
          const response = demoVisit ? { ...result, visit_id: demoVisit.id } : result
          // Only now does the new draft replace the old one, its edits and its highlight.
          setDraft({ origin, response, markdown: noteToMarkdown(response.note, label) })
          setEditedMarkdown(null)
          setEditing(false)
          setRequest({ status: "idle" })
          clearHighlight()
          // Show the transcript the note was drafted from, so its statements can light its lines.
          if (response.visit_id) setVisit(response.visit_id)
          else showTranscript({ title: "Pasted transcript", turns: response.turns })
        })
        .catch((error: unknown) => {
          const apiError =
            error instanceof ApiError ? error : new ApiError(500, "The server sent a response the app couldn't read.")
          setRequest({ status: "error", origin, error: apiError })
        })
        .finally(() => {
          gate.leave()
        })
      return true
    },
    [clearHighlight, setVisit, showTranscript, demoVisits, gate],
  )

  const lastOrigin = request.status !== "idle" ? request.origin : (draft?.origin ?? null)
  const retry = useCallback(() => {
    if (lastOrigin) generate(lastOrigin.request, lastOrigin.label)
  }, [generate, lastOrigin])

  const store = useMemo<NoteStore>(
    () => ({
      source,
      setSource,
      visitId,
      setVisitId,
      pasteText,
      setPasteText,
      draft,
      request,
      generate,
      retry,
      editedMarkdown,
      setEditedMarkdown,
      editing,
      setEditing,
    }),
    [source, visitId, pasteText, draft, request, generate, retry, editedMarkdown, editing],
  )
  return createElement(NoteContext.Provider, { value: store }, children)
}

export function useNote(): NoteStore {
  const store = useContext(NoteContext)
  if (!store) throw new Error("useNote must be used inside <NoteProvider>")
  return store
}

/** The transcript a note's line numbers refer to, as the selection store addresses it. */
export function noteTranscriptId(response: NoteResponse): string {
  return response.visit_id ?? PASTED_TRANSCRIPT_ID
}
