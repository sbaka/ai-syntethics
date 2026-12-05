import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react"

import {
  ApiError,
  ask as askApi,
  clientAssistant,
  type AskResponse,
  type Citation,
  type Visit,
} from "@/lib/api"
import { useSelection } from "@/state/selection"

interface QuestionTurn {
  id: number
  question: string
  previousQuestion?: string
}

export type AskTurn = QuestionTurn & (
  | { status: "loading" }
  | { status: "success"; response: AskResponse }
  | { status: "error"; error: ApiError }
)

interface AskStore {
  draft: string
  setDraft(text: string): void
  turns: AskTurn[]
  busy: boolean
  ask(question: string): boolean
  retry(id: number): void
}

export function citationLines(citation: Citation): number[] {
  const start = Math.min(citation.line_start, citation.line_end)
  const end = Math.max(citation.line_start, citation.line_end)
  return Array.from({ length: end - start + 1 }, (_, index) => start + index)
}

const AskContext = createContext<AskStore | null>(null)

function createRequestGate() {
  let busy = false
  let nextId = 0
  return {
    enter() {
      if (busy) return false
      busy = true
      return true
    },
    leave() { busy = false },
    nextId() { return ++nextId },
  }
}

export function AskProvider({
  children,
  includeSample,
  demoVisits,
}: {
  children: ReactNode
  includeSample: boolean
  demoVisits: Visit[]
}) {
  const { clearHighlight } = useSelection()
  const [draft, setDraft] = useState("")
  const [turns, setTurns] = useState<AskTurn[]>([])
  const [gate] = useState(createRequestGate)

  const send = useCallback((turn: QuestionTurn, retry: boolean) => {
    if (!gate.enter()) return false
    const loading: AskTurn = { ...turn, status: "loading" }
    setTurns((current) => retry ? current.map((item) => item.id === turn.id ? loading : item) : [...current, loading])
    clearHighlight()

    const pending = includeSample && demoVisits.length === 0
      ? askApi(turn.question, turn.previousQuestion)
      : clientAssistant({
          include_sample: includeSample,
          demo_visits: demoVisits,
          question: turn.question,
          previous_question: turn.previousQuestion,
        })

    const settle = (result: AskTurn) => {
      setTurns((current) => current.map((item) => item.id === turn.id ? result : item))
      gate.leave()
    }
    void pending.then(
      (response) => settle({ ...turn, status: "success", response }),
      (error: unknown) => settle({
        ...turn,
        status: "error",
        error: error instanceof ApiError ? error : new ApiError(500, "Couldn't read the answer from the server."),
      }),
    )
    return true
  }, [clearHighlight, demoVisits, gate, includeSample])

  function ask(raw: string) {
    const question = raw.trim()
    if (!question) return false
    const previous = turns.findLast((turn) => turn.status === "success")
    return send({ id: gate.nextId(), question, previousQuestion: previous?.question }, false)
  }

  function retry(id: number) {
    const turn = turns.find((item) => item.id === id)
    if (turn?.status === "error") send(turn, true)
  }

  const busy = turns.some((turn) => turn.status === "loading")
  return createElement(AskContext.Provider, { value: { draft, setDraft, turns, busy, ask, retry } }, children)
}

export function useAsk(): AskStore {
  const store = useContext(AskContext)
  if (!store) throw new Error("useAsk must be used inside <AskProvider>")
  return store
}
