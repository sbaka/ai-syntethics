"""The 20-question evaluation: run, score, summarise, save, and calibrate the threshold.

Scoring (per item):
- ``answer_ok``: ``got_found == expected_found`` and, for in-record items, every
  ``answer_contains`` term appears in the normalised answer (lowercase, whitespace
  collapsed, en dash -> hyphen).
- ``citation_ok``: for in-record items, at least one citation is from a visit in
  ``visit_ids``; for not-found items, no citations were given.
- ``correct = answer_ok and citation_ok``. An item that raises is recorded with
  ``error=str(e)`` and ``correct=False``, and the run continues.

Metrics: ``overall`` = correct / total; ``answer_accuracy`` and ``citation_accuracy`` over
the in-record items; ``not_found_accuracy`` (share correct) over the not-found items.

Items run one at a time, in file order, so a run is reproducible and stays within rate
limits.
"""

import datetime as dt
import json
import logging
import re
from collections.abc import Awaitable, Callable, Sequence
from pathlib import Path

from pydantic import BaseModel, TypeAdapter

from app.ai.cloudflare import CloudflareAI, CloudflareNotConfigured
from app.config import settings
from app.models import AskResponse, EvalItemResult, EvalSummary
from app.qa import answer
from app.retrieval.index import HybridIndex

logger = logging.getLogger(__name__)

QUESTIONS_PATH = settings.eval_dir / "questions.json"
RESULTS_DIR = settings.eval_dir / "results"
CONFIG_PATH = Path(__file__).resolve().parent.parent / "config.py"

ItemCallback = Callable[[EvalItemResult], Awaitable[None]]


class EvalQuestion(BaseModel):
    id: str
    question: str
    expected_found: bool
    answer_contains: list[str]
    visit_ids: list[str]
    source: str = ""


def load_questions(path: Path = QUESTIONS_PATH) -> list[EvalQuestion]:
    questions = TypeAdapter(list[EvalQuestion]).validate_json(path.read_bytes())
    ids = [q.id for q in questions]
    if len(set(ids)) != len(ids):
        raise ValueError(f"duplicate question ids in {path}")
    return questions


def model_ids() -> dict[str, str]:
    return {
        "generate": settings.model_generate,
        "embed": settings.model_embed,
        "rerank": settings.model_rerank,
    }


# --- scoring ---------------------------------------------------------------------------


def normalise(text: str) -> str:
    """Lowercase, en dash to hyphen, runs of whitespace to one space, trimmed."""
    return re.sub(r"\s+", " ", text.lower().replace("–", "-")).strip()


def score_item(q: EvalQuestion, resp: AskResponse) -> EvalItemResult:
    got_found = resp.found
    if q.expected_found:
        text = normalise(resp.answer or "")
        terms_ok = all(normalise(term) in text for term in q.answer_contains)
        answer_ok = got_found and terms_ok
        citation_ok = any(c.visit_id in q.visit_ids for c in resp.citations)
    else:
        answer_ok = not got_found
        citation_ok = not resp.citations
    return EvalItemResult(
        id=q.id,
        question=q.question,
        expected_found=q.expected_found,
        got_found=got_found,
        answer=resp.answer,
        citations=resp.citations,
        answer_ok=answer_ok,
        citation_ok=citation_ok,
        correct=answer_ok and citation_ok,
        error=None,
    )


def error_item(q: EvalQuestion, exc: Exception) -> EvalItemResult:
    return EvalItemResult(
        id=q.id,
        question=q.question,
        expected_found=q.expected_found,
        got_found=None,
        answer=None,
        citations=[],
        answer_ok=False,
        citation_ok=False,
        correct=False,
        error=str(exc) or type(exc).__name__,
    )


def _ratio(hits: int, total: int) -> float:
    return round(hits / total, 4) if total else 0.0


def summarise(
    items: list[EvalItemResult],
    threshold: float,
    run_at: dt.datetime,
    models: dict[str, str],
) -> EvalSummary:
    in_record = [i for i in items if i.expected_found]
    not_found = [i for i in items if not i.expected_found]
    return EvalSummary(
        run_at=run_at,
        models=models,
        threshold=threshold,
        total=len(items),
        overall=_ratio(sum(i.correct for i in items), len(items)),
        answer_accuracy=_ratio(sum(i.answer_ok for i in in_record), len(in_record)),
        citation_accuracy=_ratio(sum(i.citation_ok for i in in_record), len(in_record)),
        not_found_accuracy=_ratio(sum(i.correct for i in not_found), len(not_found)),
        items=items,
    )


def save_results(summary: EvalSummary, results_dir: Path = RESULTS_DIR) -> tuple[Path, Path]:
    """Write ``latest.json`` and ``{run_at:%Y%m%dT%H%M%S}.json`` (indent 2, UTF-8)."""
    results_dir.mkdir(parents=True, exist_ok=True)
    body = summary.model_dump_json(indent=2) + "\n"
    stamped = results_dir / f"{summary.run_at:%Y%m%dT%H%M%S}.json"
    latest = results_dir / "latest.json"
    for path in (stamped, latest):
        path.write_text(body, encoding="utf-8", newline="\n")
    return latest, stamped


def load_latest(results_dir: Path = RESULTS_DIR) -> EvalSummary | None:
    path = results_dir / "latest.json"
    if not path.exists():
        return None
    return EvalSummary.model_validate_json(path.read_bytes())


# --- run -------------------------------------------------------------------------------


async def run_eval(
    index: HybridIndex,
    ai: CloudflareAI,
    threshold: float,
    on_item: ItemCallback | None = None,
    *,
    questions: Sequence[EvalQuestion] | None = None,
    results_dir: Path = RESULTS_DIR,
) -> EvalSummary:
    """Answer every question, score it, save the results and return the summary.

    A failing item is recorded as an error and the run continues. Missing or rejected
    credentials (``CloudflareNotConfigured``) abort the run, since every item would fail.
    """
    qs = list(questions) if questions is not None else load_questions()
    run_at = dt.datetime.now(dt.UTC).replace(microsecond=0)
    items: list[EvalItemResult] = []
    for q in qs:
        try:
            resp = await answer(q.question, index, ai, threshold)
        except CloudflareNotConfigured:
            raise
        except Exception as exc:
            item = error_item(q, exc)
            logger.warning("eval: %s error=%s", q.id, type(exc).__name__)
        else:
            item = score_item(q, resp)
            logger.info("eval: %s found=%s correct=%s", q.id, item.got_found, item.correct)
        items.append(item)
        if on_item is not None:
            await on_item(item)

    summary = summarise(items, threshold, run_at, model_ids())
    save_results(summary, results_dir)
    logger.info("eval: done overall=%.4f", summary.overall)
    return summary


# --- calibration -----------------------------------------------------------------------


class Calibration(BaseModel):
    threshold: float
    overlap: bool
    gated_correctly: int
    total: int
    min_in_record: float
    max_not_found: float
    scores: dict[str, float]


def choose_threshold(in_record: list[float], not_found: list[float]) -> tuple[float, bool, int]:
    """Pick the not-found threshold from the top rerank scores of the two groups.

    An item counts as gated correctly when an in-record score is ``>= threshold`` or a
    not-found score is ``< threshold`` (the gate in ``qa.answer``). If the groups separate,
    the threshold is the midpoint between the highest not-found score and the lowest
    in-record score. If they overlap, every midpoint between adjacent distinct scores (and
    a point just outside each end) is tried and the one gating the most items correctly
    wins; ties go to the lowest threshold, because a wrongly passed not-found question can
    still be declined by the model, while a wrongly gated in-record question cannot.

    Returns ``(threshold, overlap, gated_correctly)``.
    """
    if not in_record or not not_found:
        raise ValueError("calibration needs both in-record and not-found items")

    def gated(t: float) -> int:
        return sum(s >= t for s in in_record) + sum(s < t for s in not_found)

    lo, hi = min(in_record), max(not_found)
    if hi < lo:
        t = (hi + lo) / 2
        return t, False, gated(t)

    points = sorted(set(in_record) | set(not_found))
    candidates = [points[0] - 1.0, points[-1] + 1.0]
    candidates += [(a + b) / 2 for a, b in zip(points, points[1:], strict=False)]
    best = min(candidates, key=lambda t: (-gated(t), t))
    return best, True, gated(best)


async def calibrate(
    index: HybridIndex, questions: Sequence[EvalQuestion] | None = None
) -> Calibration:
    """Retrieval only (no generation): take each item's top rerank score and choose a gate."""
    qs = list(questions) if questions is not None else load_questions()
    scores: dict[str, float] = {}
    for q in qs:
        hits = await index.search(q.question)
        scores[q.id] = hits[0].rerank_score if hits else float("-inf")
    in_record = [scores[q.id] for q in qs if q.expected_found]
    not_found = [scores[q.id] for q in qs if not q.expected_found]
    threshold, overlap, ok = choose_threshold(in_record, not_found)
    return Calibration(
        threshold=round(threshold, 4),
        overlap=overlap,
        gated_correctly=ok,
        total=len(qs),
        min_in_record=min(in_record),
        max_not_found=max(not_found),
        scores=scores,
    )


THRESHOLD_LINE = re.compile(
    r"^(?P<head>[ \t]+not_found_threshold:[ \t]*float[ \t]*=[ \t]*)"
    r"(?P<value>-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)"
    r"(?P<tail>[ \t]*(?:#[^\r\n]*)?\r?)$",
    re.MULTILINE,
)


def write_threshold(threshold: float, config_path: Path = CONFIG_PATH) -> None:
    """Rewrite the ``not_found_threshold`` default in ``config.py`` in place.

    Only the number changes; the file's own line endings (LF or CRLF) are kept.
    """
    with config_path.open(encoding="utf-8", newline="") as f:
        source = f.read()
    matches = THRESHOLD_LINE.findall(source)
    if len(matches) != 1:
        raise RuntimeError(f"expected one not_found_threshold line in {config_path}")
    value = json.dumps(round(threshold, 4))
    updated = THRESHOLD_LINE.sub(lambda m: f"{m['head']}{value}{m['tail']}", source)
    with config_path.open("w", encoding="utf-8", newline="") as f:
        f.write(updated)
