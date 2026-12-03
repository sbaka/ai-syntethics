/**
 * Ask store: the question being typed, the last question asked and its result.
 *
 * It lives above the workspace layout, so the Ask view keeps its question and answer when its tab
 * is hidden or when the layout switches between wide and narrow (which remounts the panels). The
 * request also runs here, so it finishes even if the view unmounts while it is in flight.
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

import { ApiError, ask as askApi, type AskResponse, type Citation } from "@/lib/api"
import { useSelection } from "@/state/selection"

export type AskResult =
  | { status: "idle" }
  | { status: "loading"; question: string }
  | { status: "success"; question: string; response: AskResponse }
  | { status: "error"; question: string; error: ApiError }

export interface AskStore {
  /** The text in the question box. */
  draft: string
  setDraft(text: string): void
  result: AskResult
  /**
   * Ask a question. Returns false, and does nothing, while a request is in flight or when the
   * question is blank.
   */
  ask(question: string): boolean
  /** Ask the last question again. */
  retry(): void
}

/** All line numbers a citation covers, in order. */
export function citationLines(citation: Citation): number[] {
  const start = Math.min(citation.line_start, citation.line_end)
  const end = Math.max(citation.line_start, citation.line_end)
  return Array.from({ length: end - start + 1 }, (_, i) => start + i)
}

/**
 * One request at a time. Not React state: a second Enter in the same tick must see the first
 * request at once, before any re-render.
 */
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

const AskContext = createContext<AskStore | null>(null)

export function AskProvider({ children }: { children: ReactNode }) {
  const { highlightLines, clearHighlight } = useSelection()
  const [draft, setDraft] = useState("")
  const [result, setResult] = useState<AskResult>({ status: "idle" })
  const [gate] = useState(createGate)

  const ask = useCallback(
    (raw: string) => {
      const question = raw.trim()
      if (!question || !gate.enter()) return false
      setResult({ status: "loading", question })
      // The previous answer's sources don't apply to the new question.
      clearHighlight()
      askApi(question)
        .then((response) => {
          setResult({ status: "success", question, response })
          // Light the first source straight away; the chips light the others.
          const first = response.found ? response.citations[0] : undefined
          if (first) highlightLines(first.visit_id, citationLines(first))
        })
        .catch((error: unknown) => {
          // Anything that isn't an ApiError is a response the app couldn't read.
          const apiError =
            error instanceof ApiError ? error : new ApiError(500, "The server sent a response the app couldn't read.")
          setResult({ status: "error", question, error: apiError })
        })
        .finally(() => {
          gate.leave()
        })
      return true
    },
    [highlightLines, clearHighlight, gate],
  )

  const lastQuestion = result.status === "idle" ? null : result.question
  const retry = useCallback(() => {
    if (lastQuestion) ask(lastQuestion)
  }, [ask, lastQuestion])

  const store = useMemo<AskStore>(
    () => ({ draft, setDraft, result, ask, retry }),
    [draft, result, ask, retry],
  )
  return createElement(AskContext.Provider, { value: store }, children)
}

export function useAsk(): AskStore {
  const store = useContext(AskContext)
  if (!store) throw new Error("useAsk must be used inside <AskProvider>")
  return store
}
