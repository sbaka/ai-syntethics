"""HTTP routes under ``/api``."""

import asyncio
import logging
from collections.abc import AsyncIterator
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from sse_starlette import EventSourceResponse

from app.ai.cloudflare import CloudflareAI, CloudflareNotConfigured, get_ai
from app.config import settings
from app.eval.runner import load_latest, run_eval
from app.models import (
    AskRequest,
    AskResponse,
    ClientAssistantRequest,
    EvalItemResult,
    EvalSummary,
    NoteRequest,
    NoteResponse,
    Patient,
    Visit,
    VisitSummary,
)
from app.notes import draft_note, parse_transcript
from app.qa import answer, answer_from_visits
from app.record import get_visit, load_patient, load_visits
from app.retrieval.index import HybridIndex, get_index

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api")

# One evaluation at a time across the process. The run is a task that holds the lock until
# it finishes, so a client that disconnects mid-stream doesn't free the lock early and the
# results are still written.
eval_lock = asyncio.Lock()
_eval_tasks: set[asyncio.Task[None]] = set()

EvalEvent = tuple[Literal["item", "done", "error"], str]


@router.get("/patient")
def patient() -> Patient:
    return load_patient()


@router.get("/visits")
def visits() -> list[VisitSummary]:
    return [
        VisitSummary(id=v.id, date=v.date, visit_type=v.visit_type, clinician=v.clinician)
        for v in load_visits()
    ]


@router.get("/visits/{visit_id}")
def visit(visit_id: str) -> Visit:
    return get_visit(visit_id)


@router.post("/ask")
async def ask(
    body: AskRequest,
    index: Annotated[HybridIndex, Depends(get_index)],
    ai: Annotated[CloudflareAI, Depends(get_ai)],
) -> AskResponse:
    question = body.question.strip()
    if not question:
        raise HTTPException(status_code=422, detail="Question is empty")
    return await answer(question, index, ai, settings.not_found_threshold, body.previous_question)


@router.post("/client-assistant")
async def client_assistant(
    body: ClientAssistantRequest, ai: Annotated[CloudflareAI, Depends(get_ai)]
) -> AskResponse:
    """Summarize a synthetic record or answer a question about browser-local demo sessions."""
    sample = load_visits() if body.include_sample else []
    record = [*sample, *body.demo_visits]
    if len({v.id for v in record}) != len(record):
        raise HTTPException(status_code=422, detail="Session IDs must be unique")
    if sum(len(t.text) + len(t.speaker) for v in record for t in v.turns) > 40000:
        raise HTTPException(
            status_code=422, detail="This synthetic record is too long to summarize"
        )
    return await answer_from_visits(record, ai, body.question, body.previous_question)


@router.post("/notes")
async def notes(body: NoteRequest, ai: Annotated[CloudflareAI, Depends(get_ai)]) -> NoteResponse:
    if body.visit_id is not None:
        return await draft_note(get_visit(body.visit_id).turns, body.visit_id, ai)
    turns = parse_transcript(body.transcript or "")
    if not turns:
        raise HTTPException(status_code=422, detail="Transcript is empty")
    return await draft_note(turns, None, ai)


@router.get("/eval/latest")
def eval_latest() -> EvalSummary:
    summary = load_latest()
    if summary is None:
        raise HTTPException(status_code=404, detail="No evaluation results yet")
    return summary


async def _run_eval_task(
    index: HybridIndex, ai: CloudflareAI, queue: asyncio.Queue[EvalEvent | None]
) -> None:
    """Run the eval, pushing ``item`` and ``done`` events; release the lock when finished."""
    try:

        async def on_item(item: EvalItemResult) -> None:
            await queue.put(("item", item.model_dump_json()))

        summary = await run_eval(index, ai, settings.not_found_threshold, on_item)
        await queue.put(("done", summary.model_dump_json()))
    except CloudflareNotConfigured:
        await queue.put(("error", '{"detail": "Cloudflare credentials not configured"}'))
    except Exception as exc:
        logger.error("eval run failed: %s", type(exc).__name__)
        await queue.put(("error", '{"detail": "Evaluation failed"}'))
    finally:
        eval_lock.release()
        await queue.put(None)


@router.post("/eval/run")
async def eval_run(
    index: Annotated[HybridIndex, Depends(get_index)],
    ai: Annotated[CloudflareAI, Depends(get_ai)],
) -> EventSourceResponse:
    """Stream the eval as SSE: one ``item`` event per question, then ``done``."""
    if eval_lock.locked():
        raise HTTPException(status_code=409, detail="An evaluation is already running")
    await eval_lock.acquire()  # uncontended, so this doesn't yield
    queue: asyncio.Queue[EvalEvent | None] = asyncio.Queue()
    task = asyncio.create_task(_run_eval_task(index, ai, queue))
    _eval_tasks.add(task)
    task.add_done_callback(_eval_tasks.discard)

    async def events() -> AsyncIterator[dict[str, str]]:
        while (event := await queue.get()) is not None:
            name, data = event
            yield {"event": name, "data": data}

    return EventSourceResponse(events())
