/**
 * Selection store: which transcript the right-hand pane shows, and which of its lines are lit.
 *
 * Every view drives the transcript pane through this store:
 *   - `setVisit(id)` opens a stored visit.
 *   - `highlightLines(visitId, lines)` opens that visit, scrolls to the lines and lights them.
 *     Calling it again with the same arguments replays the arrival (`highlightKey` changes).
 *   - `showTranscript({ title, turns })` shows a transcript that is not in the record (for
 *     example one pasted into the Draft note view). It is addressed as `PASTED_TRANSCRIPT_ID`,
 *     so `highlightLines(PASTED_TRANSCRIPT_ID, [3, 4])` lights its lines the same way.
 */
import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  type ReactNode,
} from "react"

import type { Turn } from "@/lib/api"

/** The `visitId` used for a transcript shown with `showTranscript`. */
export const PASTED_TRANSCRIPT_ID = "pasted"

export interface Highlight {
  visitId: string
  lines: number[]
}

export interface PastedTranscript {
  /** Shown in the pane header, e.g. "Pasted transcript". */
  title: string
  turns: Turn[]
}

export interface SelectionState {
  visitId: string | null
  highlight: Highlight | null
  /** Increases on every `highlightLines` call; the pane replays the arrival when it changes. */
  highlightKey: number
  /** The transcript shown when `visitId === PASTED_TRANSCRIPT_ID`. */
  pasted: PastedTranscript | null
  /** Increases on every `showTranscript` call, so a new paste resets the pane's scroll and lit state. */
  pastedKey: number
}

export interface SelectionActions {
  setVisit(id: string): void
  highlightLines(visitId: string, lines: number[]): void
  clearHighlight(): void
  showTranscript(transcript: PastedTranscript): void
}

export type SelectionStore = SelectionState & SelectionActions

type Action =
  | { type: "setVisit"; id: string }
  | { type: "highlight"; visitId: string; lines: number[] }
  | { type: "clearHighlight" }
  | { type: "showTranscript"; transcript: PastedTranscript }

const initialState: SelectionState = {
  visitId: null,
  highlight: null,
  highlightKey: 0,
  pasted: null,
  pastedKey: 0,
}

function reducer(state: SelectionState, action: Action): SelectionState {
  switch (action.type) {
    case "setVisit":
      if (state.visitId === action.id) return state
      return {
        ...state,
        visitId: action.id,
        // A highlight only survives if it belongs to the visit being opened.
        highlight: state.highlight?.visitId === action.id ? state.highlight : null,
      }
    case "highlight": {
      const lines = [...new Set(action.lines)].sort((a, b) => a - b)
      return {
        ...state,
        visitId: action.visitId,
        highlight: lines.length > 0 ? { visitId: action.visitId, lines } : null,
        highlightKey: state.highlightKey + 1,
      }
    }
    case "clearHighlight":
      return state.highlight ? { ...state, highlight: null } : state
    case "showTranscript":
      return {
        ...state,
        visitId: PASTED_TRANSCRIPT_ID,
        pasted: action.transcript,
        pastedKey: state.pastedKey + 1,
        highlight: null,
      }
  }
}

const SelectionContext = createContext<SelectionStore | null>(null)

declare global {
  interface Window {
    /** Development only: drive the transcript pane from devtools. */
    __selection?: SelectionActions
  }
}

export function SelectionProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState)

  const actions = useMemo<SelectionActions>(
    () => ({
      setVisit: (id) => dispatch({ type: "setVisit", id }),
      highlightLines: (visitId, lines) => dispatch({ type: "highlight", visitId, lines }),
      clearHighlight: () => dispatch({ type: "clearHighlight" }),
      showTranscript: (transcript) => dispatch({ type: "showTranscript", transcript }),
    }),
    [],
  )

  useEffect(() => {
    if (!import.meta.env.DEV) return
    window.__selection = actions
    return () => {
      delete window.__selection
    }
  }, [actions])

  const store = useMemo<SelectionStore>(() => ({ ...state, ...actions }), [state, actions])
  return createElement(SelectionContext.Provider, { value: store }, children)
}

export function useSelection(): SelectionStore {
  const store = useContext(SelectionContext)
  if (!store) throw new Error("useSelection must be used inside <SelectionProvider>")
  return store
}
