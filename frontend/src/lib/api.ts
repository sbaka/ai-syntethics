/**
 * Typed client for the FastAPI backend.
 *
 * Every type comes from `api-types.ts`, which is generated from the backend's OpenAPI schema
 * (`npm run gen:api` with the backend running). Requests go to `/api`, which Vite proxies to
 * `http://localhost:8000` in development.
 */
import type { components } from "./api-types"

type Schemas = components["schemas"]

export type Patient = Schemas["Patient"]
export type Visit = Schemas["Visit"]
export type VisitSummary = Schemas["VisitSummary"]
export type Turn = Schemas["Turn"]
export type Chunk = Schemas["Chunk"]
export type ScoredChunk = Schemas["ScoredChunk"]
export type Citation = Schemas["Citation"]
export type AskRequest = Schemas["AskRequest"]
export type AskResponse = Schemas["AskResponse"]
export type ClientAssistantRequest = Schemas["ClientAssistantRequest"]
export type NoteRequest = Schemas["NoteRequest"]
export type NoteResponse = Schemas["NoteResponse"]
export type NoteStatement = Schemas["NoteStatement"]
export type SoapNote = Schemas["SoapNote"]
export type EvalItemResult = Schemas["EvalItemResult"]
export type EvalSummary = Schemas["EvalSummary"]

const BASE_URL = "/api"

/** A non-2xx response. `detail` is the server's message, ready to show in the UI. */
export class ApiError extends Error {
  readonly status: number
  readonly detail: string

  constructor(status: number, detail: string) {
    super(detail)
    this.name = "ApiError"
    this.status = status
    this.detail = detail
  }
}

/** Turn FastAPI's `detail` (a string, or a list of validation errors) into one message. */
function detailMessage(body: unknown, fallback: string): string {
  if (body && typeof body === "object" && "detail" in body) {
    const detail = (body as { detail: unknown }).detail
    if (typeof detail === "string") return detail
    if (Array.isArray(detail)) {
      const messages = detail
        .map((item) => (item && typeof item === "object" && "msg" in item ? String(item.msg) : null))
        .filter((msg): msg is string => msg !== null)
      if (messages.length > 0) return messages.join("; ")
    }
  }
  return fallback
}

const GATEWAY_STATUSES = new Set([502, 503, 504])

/** Status 0 marks "server unreachable". */
function unreachable(): ApiError {
  return new ApiError(0, "Cannot reach the server. Is the backend running?")
}

async function toApiError(response: Response): Promise<ApiError> {
  const fallback = response.statusText || `Request failed with status ${response.status}`
  let body: unknown = null
  try {
    body = await response.json()
  } catch {
    // Not JSON (e.g. the proxy's own error page). Use the status text.
  }
  // A gateway error without a JSON body comes from the dev proxy, not FastAPI: the backend is down.
  if (body === null && GATEWAY_STATUSES.has(response.status)) return unreachable()
  return new ApiError(response.status, detailMessage(body, fallback))
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers: { Accept: "application/json", ...init?.headers },
    })
  } catch {
    // fetch only rejects on network failure; status 0 marks "server unreachable".
    throw unreachable()
  }
  if (!response.ok) throw await toApiError(response)
  return (await response.json()) as T
}

function postJson<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
}

export function getPatient(): Promise<Patient> {
  return request<Patient>("/patient")
}

export function getVisits(): Promise<VisitSummary[]> {
  return request<VisitSummary[]>("/visits")
}

export function getVisit(id: string): Promise<Visit> {
  return request<Visit>(`/visits/${encodeURIComponent(id)}`)
}

export function ask(question: string, previousQuestion?: string): Promise<AskResponse> {
  const body: AskRequest = { question, previous_question: previousQuestion }
  return postJson<AskResponse>("/ask", body)
}

export function clientAssistant(body: ClientAssistantRequest): Promise<AskResponse> {
  return postJson<AskResponse>("/client-assistant", body)
}

export function draftNote(req: NoteRequest): Promise<NoteResponse> {
  return postJson<NoteResponse>("/notes", req)
}

/** The latest eval results. Throws `ApiError` with status 404 when no run exists yet. */
export function getLatestEval(): Promise<EvalSummary> {
  return request<EvalSummary>("/eval/latest")
}

interface SseFrame {
  event: string
  data: string
}

/** Parse one SSE frame (the text between blank lines). Returns null for comment-only frames. */
function parseFrame(raw: string): SseFrame | null {
  let event = "message"
  const data: string[] = []
  for (const line of raw.split("\n")) {
    if (line === "" || line.startsWith(":")) continue
    const colon = line.indexOf(":")
    const field = colon === -1 ? line : line.slice(0, colon)
    let value = colon === -1 ? "" : line.slice(colon + 1)
    if (value.startsWith(" ")) value = value.slice(1)
    if (field === "event") event = value
    else if (field === "data") data.push(value)
  }
  return data.length === 0 ? null : { event, data: data.join("\n") }
}

/**
 * Run the evaluation and stream progress: `onItem` per question, then `onDone` with the summary.
 *
 * EventSource can't POST, so this reads the SSE stream from `fetch` directly. Errors (a non-2xx
 * response such as 409 "already running" or 503 "credentials not configured", an `error` event,
 * a dropped connection) go to `onError` as an `ApiError`. Returns a function that aborts the
 * stream; aborting calls nothing.
 */
export function runEval(
  onItem: (item: EvalItemResult) => void,
  onDone: (summary: EvalSummary) => void,
  onError?: (error: ApiError) => void,
): () => void {
  const controller = new AbortController()
  const fail = (error: ApiError) => {
    if (!controller.signal.aborted) onError?.(error)
  }

  const handleFrame = (frame: SseFrame): boolean => {
    const payload: unknown = JSON.parse(frame.data)
    if (frame.event === "item") {
      onItem(payload as EvalItemResult)
    } else if (frame.event === "done") {
      onDone(payload as EvalSummary)
      return true
    } else if (frame.event === "error") {
      fail(new ApiError(500, detailMessage(payload, "Evaluation failed")))
      return true
    }
    return false
  }

  void (async () => {
    let response: Response
    try {
      response = await fetch(`${BASE_URL}/eval/run`, {
        method: "POST",
        headers: { Accept: "text/event-stream" },
        signal: controller.signal,
      })
    } catch {
      fail(unreachable())
      return
    }
    if (!response.ok) {
      fail(await toApiError(response))
      return
    }
    if (!response.body) {
      fail(new ApiError(response.status, "The server sent no event stream"))
      return
    }

    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
    let buffer = ""
    let heldCr = false
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        // Normalise CRLF/CR line endings so frames always split on "\n\n". A trailing "\r" is
        // held back in case its "\n" arrives in the next chunk.
        let text: string = (heldCr ? "\r" : "") + value
        heldCr = text.endsWith("\r")
        if (heldCr) text = text.slice(0, -1)
        buffer += text.replace(/\r\n?/g, "\n")
        let boundary = buffer.indexOf("\n\n")
        while (boundary !== -1) {
          const frame = parseFrame(buffer.slice(0, boundary))
          buffer = buffer.slice(boundary + 2)
          if (frame && handleFrame(frame)) {
            await reader.cancel()
            return
          }
          boundary = buffer.indexOf("\n\n")
        }
      }
      fail(new ApiError(0, "The evaluation stream ended before it finished"))
    } catch {
      fail(new ApiError(0, "The evaluation stream was interrupted"))
    }
  })()

  return () => controller.abort()
}

export const api = {
  getPatient,
  getVisits,
  getVisit,
  ask,
  draftNote,
  getLatestEval,
  runEval,
}
