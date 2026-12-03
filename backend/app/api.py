"""HTTP routes under ``/api``."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException

from app.ai.cloudflare import CloudflareAI, get_ai
from app.config import settings
from app.models import (
    AskRequest,
    AskResponse,
    NoteRequest,
    NoteResponse,
    Patient,
    Visit,
    VisitSummary,
)
from app.notes import draft_note, parse_transcript
from app.qa import answer
from app.record import get_visit, load_patient, load_visits
from app.retrieval.index import HybridIndex, get_index

router = APIRouter(prefix="/api")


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
    return await answer(question, index, ai, settings.not_found_threshold)


@router.post("/notes")
async def notes(body: NoteRequest, ai: Annotated[CloudflareAI, Depends(get_ai)]) -> NoteResponse:
    if body.visit_id is not None:
        return await draft_note(get_visit(body.visit_id).turns, body.visit_id, ai)
    turns = parse_transcript(body.transcript or "")
    if not turns:
        raise HTTPException(status_code=422, detail="Transcript is empty")
    return await draft_note(turns, None, ai)
