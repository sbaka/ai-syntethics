import { useCallback, useEffect, useState } from "react"

import { ApiError } from "@/lib/api"

export type RequestState<T> =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; data: T }
  | { status: "error"; error: ApiError }

type Settled<T> = { status: "success"; data: T } | { status: "error"; error: ApiError }

function asApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  return new ApiError(0, error instanceof Error ? error.message : "Request failed")
}

/**
 * Load `load(key)` whenever `key` changes; `null` means "nothing to load".
 * `load` must be stable (a module-level function). Pass `cache` to keep results across
 * key changes, so returning to an already-loaded key renders without a loading flash.
 */
export function useRequest<T>(
  key: string | null,
  load: (key: string) => Promise<T>,
  cache?: Map<string, T>,
): RequestState<T> & { retry: () => void } {
  const [attempt, setAttempt] = useState(0)
  const [settled, setSettled] = useState<{ key: string; attempt: number; result: Settled<T> } | null>(null)
  const cached = key !== null ? cache?.get(key) : undefined

  useEffect(() => {
    if (key === null || cached !== undefined) return
    let live = true
    load(key).then(
      (data) => {
        cache?.set(key, data)
        if (live) setSettled({ key, attempt, result: { status: "success", data } })
      },
      (error: unknown) => {
        if (live) setSettled({ key, attempt, result: { status: "error", error: asApiError(error) } })
      },
    )
    return () => {
      live = false
    }
  }, [key, attempt, load, cache, cached])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  if (key === null) return { status: "idle", retry }
  if (cached !== undefined) return { status: "success", data: cached, retry }
  if (settled && settled.key === key && settled.attempt === attempt) return { ...settled.result, retry }
  return { status: "loading", retry }
}
