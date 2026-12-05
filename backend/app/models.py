"""Pydantic schemas shared by the API and the pipelines."""

import datetime as dt
from typing import Literal, Self

from pydantic import BaseModel, Field, model_validator


class Turn(BaseModel):
    line: int
    speaker: str
    text: str


class Visit(BaseModel):
    id: str
    date: dt.date
    visit_type: str
    clinician: str
    turns: list[Turn]


class VisitSummary(BaseModel):
    id: str
    date: dt.date
    visit_type: str
    clinician: str


class Patient(BaseModel):
    id: str
    name: str
    dob: dt.date
    sex: str
    problems: list[str]


class Chunk(BaseModel):
    id: str
    visit_id: str
    visit_date: dt.date
    line_start: int
    line_end: int
    text: str


class ScoredChunk(BaseModel):
    chunk: Chunk
    rerank_score: float


class Citation(BaseModel):
    visit_id: str
    visit_date: dt.date
    line_start: int
    line_end: int
    quote: list[Turn]


class AskRequest(BaseModel):
    question: str
    previous_question: str | None = Field(default=None, max_length=2000)


class ClientAssistantRequest(BaseModel):
    include_sample: bool = False
    demo_visits: list[Visit] = Field(default_factory=list, max_length=50)
    question: str | None = Field(default=None, min_length=1, max_length=2000)
    previous_question: str | None = Field(default=None, max_length=2000)


class AskResponse(BaseModel):
    found: bool
    answer: str | None
    citations: list[Citation]
    retrieved: list[ScoredChunk]


class NoteStatement(BaseModel):
    text: str
    source_lines: list[int]
    supported: bool


class SoapNote(BaseModel):
    subjective: list[NoteStatement]
    objective: list[NoteStatement]
    assessment: list[NoteStatement]
    plan: list[NoteStatement]


class NoteRequest(BaseModel):
    visit_id: str | None = None
    transcript: str | None = None

    @model_validator(mode="after")
    def exactly_one_source(self) -> Self:
        if (self.visit_id is None) == (self.transcript is None):
            raise ValueError("Provide exactly one of visit_id or transcript")
        return self


class NoteResponse(BaseModel):
    status: Literal["DRAFT"]
    visit_id: str | None
    turns: list[Turn]
    note: SoapNote


class EvalItemResult(BaseModel):
    id: str
    question: str
    expected_found: bool
    got_found: bool | None
    answer: str | None
    citations: list[Citation]
    answer_ok: bool
    citation_ok: bool
    correct: bool
    error: str | None


class EvalSummary(BaseModel):
    run_at: dt.datetime
    models: dict[str, str]
    threshold: float
    total: int
    overall: float
    answer_accuracy: float
    citation_accuracy: float
    not_found_accuracy: float
    items: list[EvalItemResult]
