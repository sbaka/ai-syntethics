/**
 * Draft note store: the source the clinician picked, the pasted text, the generated note, the
 * edited Markdown and whether the editor is open.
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

import { ApiError, draftNote, type NoteRequest, type NoteResponse } from "@/lib/api"
import { noteToMarkdown } from "@/lib/note-markdown"
import { PASTED_TRANSCRIPT_ID, useSelection } from "@/state/selection"

export type NoteSource = "visit" | "paste"

/** What a note was drafted from, kept with the result so the header and export can name it. */
export interface NoteOrigin {
  request: NoteRequest
  /** "Visit 5 · Follow-up · 2026-03-18", or null for a pasted transcript. */
  label: string | null
}

export type NoteResult =
  | { status: "idle" }
  | { status: "loading"; origin: NoteOrigin }
  | { status: "success"; origin: NoteOrigin; response: NoteResponse; markdown: string }
  | { status: "error"; origin: NoteOrigin; error: ApiError }

export interface NoteStore {
  source: NoteSource
  setSource(source: NoteSource): void
  /** The visit picked in the source form; null until the clinician picks one. */
  visitId: string | null
  setVisitId(id: string): void
  pasteText: string
  setPasteText(text: string): void
  result: NoteResult
  /**
   * Draft a note. Returns false, and does nothing, while a request is in flight or when the
   * request is empty.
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

export function NoteProvider({ children }: { children: ReactNode }) {
  const { clearHighlight, setVisit, showTranscript } = useSelection()
  const [source, setSource] = useState<NoteSource>("visit")
  const [visitId, setVisitId] = useState<string | null>(null)
  const [pasteText, setPasteText] = useState("")
  const [result, setResult] = useState<NoteResult>({ status: "idle" })
  const [editedMarkdown, setEditedMarkdown] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [gate] = useState(createGate)

  const generate = useCallback(
    (request: NoteRequest, label: string | null) => {
      const empty = request.visit_id ? false : !request.transcript?.trim()
      if (empty || !gate.enter()) return false
      const origin: NoteOrigin = { request, label }
      setResult({ status: "loading", origin })
      // A new draft replaces the old one, its edits and its highlight.
      setEditedMarkdown(null)
      setEditing(false)
      clearHighlight()
      draftNote(request)
        .then((response) => {
          setResult({ status: "success", origin, response, markdown: noteToMarkdown(response.note, label) })
          // Show the transcript the note was drafted from, so its statements can light its lines.
          if (response.visit_id) setVisit(response.visit_id)
          else showTranscript({ title: "Pasted transcript", turns: response.turns })
        })
        .catch((error: unknown) => {
          const apiError =
            error instanceof ApiError ? error : new ApiError(500, "The server sent a response the app couldn't read.")
          setResult({ status: "error", origin, error: apiError })
        })
        .finally(() => {
          gate.leave()
        })
      return true
    },
    [clearHighlight, setVisit, showTranscript, gate],
  )

  const lastOrigin = result.status === "idle" ? null : result.origin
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
      result,
      generate,
      retry,
      editedMarkdown,
      setEditedMarkdown,
      editing,
      setEditing,
    }),
    [source, visitId, pasteText, result, generate, retry, editedMarkdown, editing],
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
