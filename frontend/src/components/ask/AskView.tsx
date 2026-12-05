import { useEffect, useId, useRef, type FormEvent, type KeyboardEvent } from "react"
import {
  ArrowRightIcon,
  ArrowUpIcon,
  AudioLinesIcon,
  CalendarDaysIcon,
  ClipboardListIcon,
  CornerDownLeftIcon,
  Loader2Icon,
  PillIcon,
  UserRoundIcon,
} from "lucide-react"

import { AnswerCard, AnswerError, AnswerLoading } from "@/components/ask/AnswerCard"
import { AiMessageIcon, AssistantIcon } from "@/components/ui/ai-icons"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import type { SuggestedQuestion } from "@/lib/demo-patients"
import { useAsk } from "@/state/ask"

const SAMPLE_PROMPTS = [
  { label: "Latest visit", question: "What was discussed at the latest visit?", icon: CalendarDaysIcon },
  { label: "Medication changes", question: "Why was lisinopril stopped?", icon: PillIcon },
  { label: "Recent results", question: "What was the most recent A1c?", icon: ClipboardListIcon },
]

const DEMO_PROMPTS = [
  { label: "Latest session", question: "What was discussed at the latest session?", icon: CalendarDaysIcon },
  { label: "Follow-up items", question: "What did the clinician plan to follow up on?", icon: ClipboardListIcon },
]

export function AskView({
  clientName,
  sample,
  suggestedQuestions,
  hasSessions,
  onRecord,
}: {
  clientName?: string
  sample: boolean
  suggestedQuestions?: SuggestedQuestion[]
  hasSessions: boolean
  onRecord(): void
}) {
  const { draft, setDraft, turns, busy, ask, retry } = useAsk()
  const inputId = useId()
  const hintId = useId()
  const input = useRef<HTMLTextAreaElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const last = turns.at(-1)
  const prompts = suggestedQuestions?.map((question) => ({ ...question, icon: ClipboardListIcon }))
    ?? (sample ? SAMPLE_PROMPTS : DEMO_PROMPTS)
  const canAsk = Boolean(clientName && hasSessions)

  useEffect(() => {
    const panel = scroll.current
    if (last && panel) panel.scrollTop = panel.scrollHeight
  }, [last])

  function submit(question: string) {
    if (!canAsk || !ask(question)) return
    input.current?.focus()
    setDraft("")
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    submit(draft)
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    submit(draft)
  }

  return (
    <section aria-label="Patient AI chat" className="chat-surface flex h-full min-h-0 flex-col">
      <div ref={scroll} className="min-h-0 flex-1 overflow-y-auto">
        {turns.length === 0 ? (
          <div className="flex min-h-full flex-col items-center justify-center px-5 py-8 text-center max-[359px]:py-4 sm:px-8">
            <div className="assistant-mark mb-5 grid size-14 place-items-center rounded-2xl max-[359px]:mb-3 max-[359px]:size-12">
              <AssistantIcon className="size-8" />
            </div>
            <h2 className="text-[clamp(1.75rem,3vw,2.4rem)] leading-[1.1] font-bold tracking-[-0.04em] text-balance max-[359px]:text-[1.55rem]">
              {clientName ? <>What would you like to know<br className="hidden sm:block" /> about {clientName}?</> : "Ask about a patient"}
            </h2>
            <p className="mt-3 max-w-[42ch] text-base text-pretty text-muted-foreground max-[359px]:text-sm">
              {canAsk
                ? "Ask about the record and jump straight to the transcript lines behind each answer."
                : clientName
                  ? "Record a demo session to start asking questions about this patient."
                  : "Questions become available when the patient record loads."}
            </p>
            {canAsk ? (
              <ul aria-label="Suggested questions" className="mt-7 flex flex-wrap justify-center gap-2 max-[359px]:mt-5">
                {prompts.map(({ label, question, icon: Icon }) => (
                  <li key={question}>
                    <Button type="button" className="h-10 gap-2 bg-card px-3 max-[359px]:gap-1.5 max-[359px]:px-2 max-[359px]:text-xs" variant="outline" aria-label={question} onClick={() => submit(question)}>
                      <Icon aria-hidden className="text-primary" />
                      {label}
                      <ArrowRightIcon aria-hidden className="size-3 text-muted-foreground max-[359px]:hidden" />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : clientName && (
              <Button variant="outline" className="mt-6 bg-card" onClick={onRecord}>
                <AudioLinesIcon aria-hidden />
                Record session
              </Button>
            )}
          </div>
        ) : (
          <ol aria-label="Conversation" className="mx-auto flex max-w-[46rem] flex-col gap-7 px-5 pt-7 pb-5 sm:px-8">
            {turns.map((turn) => (
              <li key={turn.id} className="chat-turn min-w-0 space-y-4">
                <div className="flex items-start justify-end gap-3">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-md border border-primary/10 bg-secondary px-4 py-2.5 text-reading whitespace-pre-wrap [overflow-wrap:anywhere]">
                    <span className="sr-only">You said </span>{turn.question}
                  </div>
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg border bg-card text-muted-foreground" aria-hidden>
                    <UserRoundIcon className="size-4" />
                  </span>
                </div>
                <div className="flex min-w-0 items-start gap-3">
                  <span className="assistant-mark mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg" aria-hidden>
                    <AiMessageIcon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="mb-1.5 text-xs font-semibold text-muted-foreground">AI assistant</p>
                    {turn.status === "loading" && <AnswerLoading />}
                    {turn.status === "success" && <AnswerCard response={turn.response} />}
                    {turn.status === "error" && (
                      <AnswerError error={turn.error} disabled={busy} onRetry={() => {
                        input.current?.focus()
                        retry(turn.id)
                      }} />
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      <p className="sr-only" aria-live="polite">
        {busy ? "Searching the record…" : last?.status === "success" ? last.response.answer ?? "Not found in the record" : ""}
      </p>

      <div className="shrink-0 px-4 pt-3 pb-4 sm:px-8 sm:pb-5">
        <form className="chat-composer mx-auto max-w-[42rem] rounded-2xl border bg-card p-2" onSubmit={onSubmit}>
          <label className="sr-only" htmlFor={inputId}>Ask a question about this patient</label>
          <Textarea
            id={inputId}
            ref={input}
            aria-describedby={hintId}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
            disabled={!canAsk}
            readOnly={busy}
            maxLength={2000}
            rows={2}
            placeholder={canAsk ? "Ask a question about this patient…" : "Questions use the patient's saved sessions"}
            className="max-h-32 min-h-14 resize-none rounded-lg border-0 bg-transparent! px-3 py-2 text-base shadow-none outline-none focus-visible:border-0 focus-visible:ring-0 focus-visible:outline-none"
          />
          <div className="flex items-center justify-between gap-2 pl-3">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
              <ClipboardListIcon className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">Patient record</span>
            </span>
            <div className="flex items-center gap-2">
              <span id={hintId} className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:inline-flex">
                <CornerDownLeftIcon aria-hidden className="size-3.5" /> Enter to send
              </span>
              <Button type="submit" size="icon" className="size-10 rounded-xl" disabled={!canAsk || busy || !draft.trim()} aria-label="Send question">
                {busy ? <Loader2Icon aria-hidden className="motion-safe:animate-spin" /> : <ArrowUpIcon aria-hidden />}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </section>
  )
}
