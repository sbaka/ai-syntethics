"""Split visits into overlapping windows of transcript lines."""

from app.models import Chunk, Visit


def chunk_visit(visit: Visit, window: int = 4, overlap: int = 1) -> list[Chunk]:
    """Cut a visit into windows of ``window`` turns that share ``overlap`` turns.

    The last window always ends on the final line. A window that would only repeat lines
    already covered by the previous one is not emitted.
    """
    if window < 1 or not 0 <= overlap < window:
        raise ValueError("need window >= 1 and 0 <= overlap < window")

    turns = visit.turns
    step = window - overlap
    header = f"[{visit.date} · {visit.visit_type}]\n"
    chunks: list[Chunk] = []
    for start in range(0, len(turns), step):
        group = turns[start : start + window]
        line_start, line_end = group[0].line, group[-1].line
        body = "\n".join(f"{t.speaker}: {t.text}" for t in group)
        chunks.append(
            Chunk(
                id=f"{visit.id}:{line_start}-{line_end}",
                visit_id=visit.id,
                visit_date=visit.date,
                line_start=line_start,
                line_end=line_end,
                text=header + body,
            )
        )
        if start + window >= len(turns):
            break
    return chunks
