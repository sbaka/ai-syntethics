/**
 * Evaluation store: the latest committed results, and the run in progress.
 *
 * It lives above the workspace layout, so a tab switch or the wide/narrow layout change (which
 * remounts the panels) loses nothing. The stream is read here and is never aborted when the view
 * unmounts: the run continues on the server either way, so the rows keep arriving into the store.
 */
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"

import { api, ApiError, type EvalItemResult, type EvalSummary } from "@/lib/api"

/** The size of the fixed question set, used until a summary says otherwise. */
export const EVAL_QUESTION_COUNT = 20

export type LatestEval =
  | { status: "loading" }
  /** No run has been saved yet (the server answered 404). */
  | { status: "empty" }
  | { status: "success"; summary: EvalSummary }
  | { status: "error"; error: ApiError }

export type EvalRun =
  | { status: "idle" }
  | { status: "running"; items: EvalItemResult[] }
  /** The last run finished and its summary is now the latest. */
  | { status: "done" }
  | { status: "error"; error: ApiError }

export interface EvalStore {
  latest: LatestEval
  run: EvalRun
  /** Start a run. Returns false, and does nothing, while one is already running from this page. */
  start(): boolean
  /** Load the latest results again. */
  reload(): void
}

/** One run at a time. Not React state: a second click in the same tick must see the first at once. */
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

function asApiError(error: unknown): ApiError {
  return error instanceof ApiError
    ? error
    : new ApiError(500, "The server sent a response the app couldn't read.")
}

const EvalContext = createContext<EvalStore | null>(null)

export function EvalProvider({ children }: { children: ReactNode }) {
  const [latest, setLatest] = useState<LatestEval>({ status: "loading" })
  const [run, setRun] = useState<EvalRun>({ status: "idle" })
  const [gate] = useState(createGate)

  /** Fetch the latest results into state. `isCurrent` lets the first load ignore an unmounted provider. */
  const fetchLatest = useCallback((isCurrent: () => boolean = () => true) => {
    api.getLatestEval().then(
      (summary) => {
        if (isCurrent()) setLatest({ status: "success", summary })
      },
      (error: unknown) => {
        if (!isCurrent()) return
        const apiError = asApiError(error)
        setLatest(apiError.status === 404 ? { status: "empty" } : { status: "error", error: apiError })
      },
    )
  }, [])

  // The state starts as "loading", so the first load only has to fetch.
  useEffect(() => {
    let current = true
    fetchLatest(() => current)
    return () => {
      current = false
    }
  }, [fetchLatest])

  const reload = useCallback(() => {
    // Reloading answers a "run already in progress" notice, so it goes away.
    setRun((prev) => (prev.status === "error" ? { status: "idle" } : prev))
    setLatest({ status: "loading" })
    fetchLatest()
  }, [fetchLatest])

  const start = useCallback(() => {
    if (!gate.enter()) return false
    setRun({ status: "running", items: [] })
    // The returned abort function is deliberately dropped: leaving the view must not stop the stream.
    api.runEval(
      (item) => {
        setRun((prev) => (prev.status === "running" ? { status: "running", items: [...prev.items, item] } : prev))
      },
      (summary) => {
        setLatest({ status: "success", summary })
        setRun({ status: "done" })
        gate.leave()
      },
      (error) => {
        setRun({ status: "error", error })
        gate.leave()
      },
    )
    return true
  }, [gate])

  const store = useMemo<EvalStore>(() => ({ latest, run, start, reload }), [latest, run, start, reload])
  return createElement(EvalContext.Provider, { value: store }, children)
}

export function useEval(): EvalStore {
  const store = useContext(EvalContext)
  if (!store) throw new Error("useEval must be used inside <EvalProvider>")
  return store
}
