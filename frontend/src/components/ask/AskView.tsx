import { useId, useRef, type FormEvent, type KeyboardEvent } from "react"
import { ArrowRightIcon, CornerDownLeftIcon, Loader2Icon } from "lucide-react"

import { AnswerCard, AnswerError, AnswerLoading } from "@/components/ask/AnswerCard"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { useAsk, type AskResult } from "@/state/ask"

/** Questions from the evaluation set whose answers cite the record. */
const SUGGESTED_QUESTIONS = [
  "Why was lisinopril stopped?",
  "What was her most recent A1c?",
  "Has her Glucophage dose changed?",
  "Was she referred anywhere for her feet?",
]

/** What the polite live region says. Errors announce themselves through their role="alert" card. */
function liveMessage(result: AskResult): string {
  if (result.status === "loading") return "Searching the visits…"
  if (result.status !== "success") return ""
  const { found, citations } = result.response
  if (!found) return "Not found in the record"
  return `Answer ready, ${citations.length} ${citations.length === 1 ? "source" : "sources"}`
}

/** The Ask view: a question, a cited answer, and the cited lines lit in the transcript. */
export function AskView() {
  const { draft, setDraft, result, ask, retry } = useAsk()
  const inputId = useId()
  const hintId = useId()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const busy = result.status === "loading"

  // The suggestion list and the error card unmount once a request starts, which would drop
  // keyboard focus on <body>. Focus moves to the question box first, which stays focusable
  // (read-only, not disabled) while the request runs.
  const keepFocus = () => inputRef.current?.focus()

  const submit = (question: string) => {
    if (ask(question)) setDraft("")
  }

  const onRetry = () => {
    keepFocus()
    retry()
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    // The Ask button disables itself once the request starts; keep focus in the question box.
    keepFocus()
    submit(draft)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter asks; Shift+Enter keeps its newline. Leave IME composition alone.
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    submit(draft)
  }

  return (
    <section className="flex max-w-3xl flex-col gap-8 px-10 pt-10 pb-12">
      <header className="flex max-w-prose flex-col gap-2">
        <h2 className="text-2xl font-bold tracking-tight text-balance">Ask about the record</h2>
        <p className="text-reading text-muted-foreground">
          Each answer cites the transcript lines it rests on, and those lines light up in the transcript.
        </p>
      </header>

      <form onSubmit={onSubmit} className="flex flex-col gap-2">
        <label htmlFor={inputId} className="text-sm font-semibold">
          Question
        </label>
        <Textarea
          id={inputId}
          value={draft}
          ref={inputRef}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          // Read-only rather than disabled: a disabled control loses focus mid-request.
          readOnly={busy}
          aria-disabled={busy || undefined}
          rows={2}
          placeholder="Ask about medications, results, referrals…"
          aria-describedby={hintId}
          className="max-h-48 min-h-18 resize-none rounded-md border-input bg-card px-3 py-2.5 text-reading md:text-reading focus-visible:ring-2 aria-disabled:cursor-progress aria-disabled:bg-muted aria-disabled:text-muted-foreground"
        />
        <div className="flex items-center justify-between gap-4">
          <p id={hintId} className="text-xs text-muted-foreground">
            <kbd className="font-mono">Enter</kbd> to ask · <kbd className="font-mono">Shift+Enter</kbd> for a
            new line
          </p>
          <Button type="submit" disabled={busy || draft.trim() === ""}>
            {busy ? (
              <Loader2Icon data-icon="inline-start" aria-hidden className="animate-spin" />
            ) : (
              <CornerDownLeftIcon data-icon="inline-start" aria-hidden />
            )}
            Ask
          </Button>
        </div>
      </form>

      {/* Always mounted, so the first "Searching the visits…" is announced too. */}
      <p aria-live="polite" className="sr-only">
        {liveMessage(result)}
      </p>

      {result.status === "idle" ? (
        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold">Try a question from the record</h3>
          <ul className="flex flex-col gap-2">
            {SUGGESTED_QUESTIONS.map((question) => (
              <li key={question}>
                <button
                  type="button"
                  onClick={() => {
                    keepFocus()
                    submit(question)
                  }}
                  className="group flex w-full items-center justify-between gap-3 rounded-md bg-secondary px-3 py-2 text-left text-sm text-secondary-foreground transition-colors duration-(--duration-micro) hover:bg-secondary/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {question}
                  <ArrowRightIcon
                    aria-hidden
                    className="size-4 shrink-0 opacity-60 transition-transform duration-(--duration-micro) ease-out-quart group-hover:translate-x-0.5 group-hover:opacity-100"
                  />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <h3 className="text-lg font-semibold text-balance">{result.question}</h3>
          {result.status === "loading" && <AnswerLoading />}
          {result.status === "success" && <AnswerCard response={result.response} />}
          {result.status === "error" && <AnswerError error={result.error} onRetry={onRetry} />}
        </div>
      )}
    </section>
  )
}
