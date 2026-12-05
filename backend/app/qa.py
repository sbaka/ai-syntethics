"""Cited Q&A over the synthetic record: retrieve, gate, generate, validate citations.

The model sees only the retrieved lines and must cite them by visit and line range. Every
citation it returns is checked against the retrieved chunks; quotes are filled from the
record, never from the model.
"""

import datetime as dt
import logging
from typing import Any

from app.ai.cloudflare import CloudflareAI
from app.ai.structured import generate_json
from app.models import AskResponse, Citation, ScoredChunk, Visit
from app.record import get_visit
from app.retrieval.index import HybridIndex

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """\
You answer a clinician's questions about one patient's record. The record is synthetic \
(made-up data used for testing). You are given numbered transcript lines from the \
patient's visits, each written as "[visit_id · date] L<line>: <speaker>: <text>".

Rules:
- Answer only from the lines provided. Do not use outside knowledge or make assumptions.
- Be concise: 1 to 3 sentences, written for a clinician.
- If the question is about time (when, how long, since, before, after), include the \
visit date(s) in the answer.
- Cite every line range that supports the answer: {"visit_id", "line_start", "line_end"}, \
using the visit_id and L numbers shown. Cite only lines you were given.
- If the lines do not answer the question, set "found" to false, "answer" to "" and \
"citations" to []. Do not guess.

Reply with JSON only, matching this shape:
{"found": true, "answer": "...", "citations": [{"visit_id": "visit-01", "line_start": 3, \
"line_end": 4}]}"""

CHAT_GUIDANCE = """
An earlier question can clarify what the current question refers to. It is not evidence.
Put source references in the citations array only. Keep the answer field free of citation markers.
"""

ANSWER_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "found": {"type": "boolean"},
        "answer": {"type": "string"},
        "citations": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "visit_id": {"type": "string"},
                    "line_start": {"type": "integer"},
                    "line_end": {"type": "integer"},
                },
                "required": ["visit_id", "line_start", "line_end"],
            },
        },
    },
    "required": ["found", "answer", "citations"],
}


def format_context(retrieved: list[ScoredChunk]) -> str:
    """One line per retrieved turn, deduplicated, grouped by visit date and line order."""
    seen: set[tuple[str, int]] = set()
    rows: list[tuple[dt.date, str, int, str]] = []
    for sc in retrieved:
        chunk = sc.chunk
        visit = get_visit(chunk.visit_id)
        for turn in visit.turns:
            key = (visit.id, turn.line)
            if chunk.line_start <= turn.line <= chunk.line_end and key not in seen:
                seen.add(key)
                text = f"[{visit.id} · {visit.date}] L{turn.line}: {turn.speaker}: {turn.text}"
                rows.append((visit.date, visit.id, turn.line, text))
    rows.sort(key=lambda r: (r[0], r[1], r[2]))
    return "\n".join(r[3] for r in rows)


def _parse_reply(data: Any) -> dict[str, Any] | None:
    """The decoded reply as a dict with a bool ``found`` and a list ``citations``, else None."""
    if not isinstance(data, dict) or not isinstance(data.get("found"), bool):
        return None
    citations = data.get("citations", [])
    answer = data.get("answer", "")
    if not isinstance(citations, list) or not (answer is None or isinstance(answer, str)):
        return None
    return {"found": data["found"], "answer": answer or "", "citations": citations}


def validate_citations(
    raw: list[Any], shown: dict[str, set[int]], visits: dict[str, Visit]
) -> list[Citation]:
    """Keep citations whose every line was shown to the model for that visit; fill quotes.

    The shown lines are the union of the retrieved chunks' ranges per visit, so a range
    may straddle adjacent chunks but not a gap between them. A reversed range is swapped
    first. Malformed items and duplicates are dropped.
    """
    kept: list[Citation] = []
    seen: set[tuple[str, int, int]] = set()
    for item in raw:
        if not isinstance(item, dict):
            continue
        visit_id, start, end = item.get("visit_id"), item.get("line_start"), item.get("line_end")
        if not isinstance(visit_id, str) or type(start) is not int or type(end) is not int:
            continue
        if start > end:
            start, end = end, start
        available = shown.get(visit_id, set())
        inside = end - start < len(available) and all(
            line in available for line in range(start, end + 1)
        )
        if not inside or (visit_id, start, end) in seen:
            continue
        seen.add((visit_id, start, end))
        visit = visits[visit_id]
        quote = [t for t in visit.turns if start <= t.line <= end]
        kept.append(
            Citation(
                visit_id=visit_id,
                visit_date=visit.date,
                line_start=start,
                line_end=end,
                quote=quote,
            )
        )
    return kept


async def answer(
    question: str,
    index: HybridIndex,
    ai: CloudflareAI,
    threshold: float,
    previous_question: str | None = None,
) -> AskResponse:
    """Answer a question from the record with validated, line-level citations."""
    retrieved = await index.search(_question_context(question, previous_question))
    if not retrieved or retrieved[0].rerank_score < threshold:
        logger.info("qa: below threshold, found=False")
        return AskResponse(found=False, answer=None, citations=[], retrieved=retrieved)

    shown: dict[str, set[int]] = {}
    for item in retrieved:
        chunk = item.chunk
        shown.setdefault(chunk.visit_id, set()).update(range(chunk.line_start, chunk.line_end + 1))
    visits = {visit_id: get_visit(visit_id) for visit_id in shown}
    return await _generate_answer(
        ai,
        format_context(retrieved),
        question,
        previous_question,
        shown,
        visits,
        retrieved,
        use_chat_guidance=bool(previous_question),
    )


def _question_context(question: str, previous_question: str | None) -> str:
    if not previous_question:
        return question
    return f"Current question: {question}\nEarlier question: {previous_question}"


async def answer_from_visits(
    visits: list[Visit], ai: CloudflareAI, question: str | None, previous_question: str | None
) -> AskResponse:
    """Use the full synthetic record for a longitudinal overview or a small demo record."""
    nonempty = [visit for visit in sorted(visits, key=lambda visit: visit.date) if visit.turns]
    if not nonempty:
        return AskResponse(found=False, answer=None, citations=[], retrieved=[])

    context = "\n".join(
        f"[{visit.id} · {visit.date}] L{turn.line}: {turn.speaker}: {turn.text}"
        for visit in nonempty
        for turn in visit.turns
    )
    overview = (
        "Write a client overview of about 60 words. Cover the main topics, the most significant "
        "change over time if present, and what was documented at the latest session. "
        "Choose up to five precise supporting ranges for the separate citations array. "
        "Keep the overview itself free of reference markers."
    )
    return await _generate_answer(
        ai,
        context,
        question or overview,
        previous_question,
        {visit.id: {turn.line for turn in visit.turns} for visit in nonempty},
        {visit.id: visit for visit in nonempty},
        [],
        use_chat_guidance=True,
    )


async def _generate_answer(
    ai: CloudflareAI,
    context: str,
    question: str,
    previous_question: str | None,
    shown: dict[str, set[int]],
    visits: dict[str, Visit],
    retrieved: list[ScoredChunk],
    *,
    use_chat_guidance: bool,
) -> AskResponse:
    system_prompt = SYSTEM_PROMPT + CHAT_GUIDANCE if use_chat_guidance else SYSTEM_PROMPT
    messages = [
        {"role": "system", "content": system_prompt},
        {
            "role": "user",
            "content": f"Record lines:\n{context}\n\nQuestion: "
            f"{_question_context(question, previous_question)}",
        },
    ]
    reply = await generate_json(ai, messages, ANSWER_SCHEMA, _parse_reply, label="qa")

    citations = validate_citations(reply["citations"], shown, visits) if reply["found"] else []
    text = reply["answer"].strip()
    found = reply["found"] and bool(citations) and bool(text)
    logger.info(
        "qa: found=%s citations=%d dropped=%d",
        found,
        len(citations),
        len(reply["citations"]) - len(citations),
    )
    if not found:
        return AskResponse(found=False, answer=None, citations=[], retrieved=retrieved)
    return AskResponse(found=True, answer=text, citations=citations, retrieved=retrieved)
