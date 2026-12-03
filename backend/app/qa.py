"""Cited Q&A over the synthetic record: retrieve, gate, generate, validate citations.

The model sees only the retrieved lines and must cite them by visit and line range. Every
citation it returns is checked against the retrieved chunks; quotes are filled from the
record, never from the model.
"""

import datetime as dt
import json
import logging
from typing import Any

from app.ai.cloudflare import CloudflareAI, ModelResponseError
from app.models import AskResponse, Citation, ScoredChunk, Turn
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

RETRY_PROMPT = "Return only valid JSON matching the schema"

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


def _parse_reply(raw: str) -> dict[str, Any] | None:
    """The reply as a dict with a bool ``found`` and a list ``citations``, else None."""
    try:
        data = json.loads(raw)
    except (TypeError, ValueError):
        return None
    if not isinstance(data, dict) or not isinstance(data.get("found"), bool):
        return None
    citations = data.get("citations", [])
    answer = data.get("answer", "")
    if not isinstance(citations, list) or not (answer is None or isinstance(answer, str)):
        return None
    return {"found": data["found"], "answer": answer or "", "citations": citations}


def validate_citations(raw: list[Any], retrieved: list[ScoredChunk]) -> list[Citation]:
    """Keep citations whose every line was shown to the model for that visit; fill quotes.

    The shown lines are the union of the retrieved chunks' ranges per visit, so a range
    may straddle adjacent chunks but not a gap between them. A reversed range is swapped
    first. Malformed items and duplicates are dropped.
    """
    shown: dict[str, set[int]] = {}
    for sc in retrieved:
        lines = range(sc.chunk.line_start, sc.chunk.line_end + 1)
        shown.setdefault(sc.chunk.visit_id, set()).update(lines)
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
        inside = all(line in shown.get(visit_id, set()) for line in range(start, end + 1))
        if not inside or (visit_id, start, end) in seen:
            continue
        seen.add((visit_id, start, end))
        visit = get_visit(visit_id)
        quote: list[Turn] = [t for t in visit.turns if start <= t.line <= end]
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


async def _generate_json(ai: CloudflareAI, messages: list[dict[str, str]]) -> dict[str, Any]:
    """Call the model; on unparseable output retry once, then raise ModelResponseError."""
    raw = await ai.generate(messages, json_schema=ANSWER_SCHEMA)
    parsed = _parse_reply(raw)
    if parsed is not None:
        return parsed
    logger.warning("qa: invalid JSON from model, retrying once")
    retry = [
        *messages,
        {"role": "assistant", "content": raw},
        {"role": "user", "content": RETRY_PROMPT},
    ]
    parsed = _parse_reply(await ai.generate(retry, json_schema=ANSWER_SCHEMA))
    if parsed is None:
        raise ModelResponseError("qa: model returned invalid JSON twice")
    return parsed


async def answer(
    question: str, index: HybridIndex, ai: CloudflareAI, threshold: float
) -> AskResponse:
    """Answer a question from the record with validated, line-level citations."""
    retrieved = await index.search(question)
    if not retrieved or retrieved[0].rerank_score < threshold:
        logger.info("qa: below threshold, found=False")
        return AskResponse(found=False, answer=None, citations=[], retrieved=retrieved)

    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {
            "role": "user",
            "content": f"Record lines:\n{format_context(retrieved)}\n\nQuestion: {question}",
        },
    ]
    reply = await _generate_json(ai, messages)

    citations = validate_citations(reply["citations"], retrieved) if reply["found"] else []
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
