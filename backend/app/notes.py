"""Draft SOAP notes from a visit transcript, with every statement tied to its source lines.

The model sees the numbered turns and must cite the line numbers behind each statement.
Citations are checked against the transcript: invalid line numbers are dropped, and a
statement left with no valid source line is marked unsupported rather than hidden.
"""

import logging
import re
from typing import Any

from app.ai.cloudflare import CloudflareAI
from app.ai.structured import generate_json
from app.models import NoteResponse, NoteStatement, SoapNote, Turn

logger = logging.getLogger(__name__)

SPEAKER_RE = re.compile(r"^\s*([A-Za-z][\w .'-]{0,30}):\s*(.+)$")
SECTIONS = ("subjective", "objective", "assessment", "plan")
NOTE_MAX_TOKENS = 3000

SYSTEM_PROMPT = """\
You draft a SOAP note from one visit transcript. The transcript is synthetic (made-up data \
used for testing). Each line is written as "L<line>: <speaker>: <text>".

Rules:
- Write concise clinical statements, one fact per statement, for the sections subjective, \
objective, assessment and plan.
- Every statement must cite the line numbers it comes from, in "source_lines", using the L \
numbers shown.
- Use only facts stated in the transcript. Add nothing beyond it, and do not invent vitals, \
doses or any other values.
- A section may be empty if the transcript has nothing for it.

Reply with JSON only, matching this shape:
{"subjective": [{"text": "...", "source_lines": [1, 2]}], "objective": [], \
"assessment": [], "plan": []}"""

_STATEMENT_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "text": {"type": "string"},
        "source_lines": {"type": "array", "items": {"type": "integer"}},
    },
    "required": ["text", "source_lines"],
}

NOTE_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {section: {"type": "array", "items": _STATEMENT_SCHEMA} for section in SECTIONS},
    "required": list(SECTIONS),
}


def parse_transcript(text: str) -> list[Turn]:
    """Split pasted text into numbered turns.

    ``Speaker: text`` lines keep their speaker; any other non-blank line becomes a turn
    from "Unknown". Lines are numbered from 1 over the non-blank lines.
    """
    turns: list[Turn] = []
    for raw in text.splitlines():
        if not raw.strip():
            continue
        match = SPEAKER_RE.match(raw)
        if match:
            speaker, body = match.group(1).strip(), match.group(2).strip()
        else:
            speaker, body = "Unknown", raw.strip()
        turns.append(Turn(line=len(turns) + 1, speaker=speaker, text=body))
    return turns


def format_turns(turns: list[Turn]) -> str:
    return "\n".join(f"L{t.line}: {t.speaker}: {t.text}" for t in turns)


def _parse_reply(data: Any) -> dict[str, list[dict[str, Any]]] | None:
    """The decoded reply if all four sections are lists of {text, source_lines}, else None."""
    if not isinstance(data, dict):
        return None
    sections: dict[str, list[dict[str, Any]]] = {}
    for name in SECTIONS:
        items = data.get(name)
        if not isinstance(items, list):
            return None
        for item in items:
            if (
                not isinstance(item, dict)
                or not isinstance(item.get("text"), str)
                or not isinstance(item.get("source_lines"), list)
            ):
                return None
        sections[name] = items
    return sections


def _statements(items: list[dict[str, Any]], line_count: int) -> list[NoteStatement]:
    """Validate one section: drop blank statements and bad line numbers, then set supported."""
    statements: list[NoteStatement] = []
    for item in items:
        text = item["text"].strip()
        if not text:
            continue
        lines = sorted({n for n in item["source_lines"] if type(n) is int and 1 <= n <= line_count})
        statements.append(NoteStatement(text=text, source_lines=lines, supported=bool(lines)))
    return statements


async def draft_note(turns: list[Turn], visit_id: str | None, ai: CloudflareAI) -> NoteResponse:
    """Draft a SOAP note whose statements cite the transcript lines they came from."""
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": f"Transcript:\n{format_turns(turns)}"},
    ]
    reply = await generate_json(
        ai, messages, NOTE_SCHEMA, _parse_reply, label="notes", max_tokens=NOTE_MAX_TOKENS
    )
    note = SoapNote(
        subjective=_statements(reply["subjective"], len(turns)),
        objective=_statements(reply["objective"], len(turns)),
        assessment=_statements(reply["assessment"], len(turns)),
        plan=_statements(reply["plan"], len(turns)),
    )
    statements = [*note.subjective, *note.objective, *note.assessment, *note.plan]
    logger.info(
        "notes: turns=%d statements=%d unsupported=%d",
        len(turns),
        len(statements),
        sum(not s.supported for s in statements),
    )
    return NoteResponse(status="DRAFT", visit_id=visit_id, turns=turns, note=note)
