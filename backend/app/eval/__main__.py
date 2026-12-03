"""Run the evaluation: ``uv run python -m app.eval [--calibrate]``.

Builds its own index and Workers AI client, so no server is needed.

- Without flags: answers all questions with the configured threshold, prints a table and
  the four metrics, and writes ``eval/results/latest.json`` plus a timestamped copy.
- ``--calibrate``: retrieval only (no generation). Prints each item's top rerank score
  and the chosen threshold, and writes it into ``app/config.py`` as
  ``not_found_threshold``.
"""

import argparse
import asyncio
import logging
import sys

from app.ai.cloudflare import CloudflareNotConfigured, ModelResponseError, get_ai
from app.config import settings
from app.eval.runner import (
    CONFIG_PATH,
    RESULTS_DIR,
    calibrate,
    load_questions,
    run_eval,
    write_threshold,
)
from app.models import EvalItemResult, EvalSummary
from app.record import load_visits
from app.retrieval.index import HybridIndex

NOT_CONFIGURED = (
    "Cloudflare credentials not configured. "
    "Set CF_ACCOUNT_ID and CF_API_TOKEN in the repo-root .env (see .env.example)."
)
QUESTION_WIDTH = 58


def _mark(ok: bool) -> str:
    return "ok" if ok else "--"


def _found(value: bool | None) -> str:
    return "err" if value is None else ("yes" if value else "no")


def _short(text: str, width: int = QUESTION_WIDTH) -> str:
    return text if len(text) <= width else text[: width - 3] + "..."


def print_row(item: EvalItemResult) -> None:
    print(
        f"{item.id:<4} {_found(item.expected_found):<4} {_found(item.got_found):<4} "
        f"{_mark(item.answer_ok):<4} {_mark(item.citation_ok):<4} "
        f"{'PASS' if item.correct else 'FAIL':<5} {_short(item.question)}",
        flush=True,
    )


def print_summary(summary: EvalSummary) -> None:
    in_record = sum(i.expected_found for i in summary.items)
    not_found = summary.total - in_record
    correct = sum(i.correct for i in summary.items)
    errors = [i for i in summary.items if i.error]
    print()
    print(f"overall             {summary.overall:.4f}  ({correct}/{summary.total})")
    print(f"answer_accuracy     {summary.answer_accuracy:.4f}  (over {in_record} in-record)")
    print(f"citation_accuracy   {summary.citation_accuracy:.4f}  (over {in_record} in-record)")
    print(f"not_found_accuracy  {summary.not_found_accuracy:.4f}  (over {not_found} not-found)")
    print(f"threshold           {summary.threshold}")
    for item in errors:
        print(f"error {item.id}: {item.error}")
    print(f"results written to {RESULTS_DIR / 'latest.json'}")


async def _build_index() -> HybridIndex:
    index = HybridIndex(get_ai())
    await index.build(load_visits())
    return index


async def run(calibrate_only: bool) -> int:
    if not settings.cloudflare_configured:
        print(NOT_CONFIGURED, file=sys.stderr)
        return 1
    ai = get_ai()
    try:
        index = await _build_index()
        if calibrate_only:
            questions = load_questions()
            result = await calibrate(index, questions)
            print(f"{'id':<4} {'exp':<4} {'top score':>10}  question")
            for q in questions:
                exp = "yes" if q.expected_found else "no"
                print(f"{q.id:<4} {exp:<4} {result.scores[q.id]:>10.4f}  {_short(q.question)}")
            print()
            print(f"lowest in-record top score   {result.min_in_record:.4f}")
            print(f"highest not-found top score  {result.max_not_found:.4f}")
            how = "best split (scores overlap)" if result.overlap else "midpoint"
            print(f"gated correctly              {result.gated_correctly}/{result.total}")
            print(f"not_found_threshold = {result.threshold}  ({how})")
            write_threshold(result.threshold)
            print(f"written to {CONFIG_PATH}")
            return 0

        print(f"{'id':<4} {'exp':<4} {'got':<4} {'ans':<4} {'cit':<4} {'':<5} question")

        async def on_item(item: EvalItemResult) -> None:
            print_row(item)

        summary = await run_eval(index, ai, settings.not_found_threshold, on_item)
        print_summary(summary)
        return 0
    except CloudflareNotConfigured:
        print(NOT_CONFIGURED, file=sys.stderr)
        return 1
    except ModelResponseError as exc:
        print(f"Model call failed: {exc}", file=sys.stderr)
        return 1
    finally:
        await ai.aclose()


def main() -> int:
    parser = argparse.ArgumentParser(
        prog="python -m app.eval",
        description=__doc__,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument(
        "--calibrate",
        action="store_true",
        help="retrieval only: choose not_found_threshold and write it to app/config.py",
    )
    args = parser.parse_args()
    logging.basicConfig(level=logging.WARNING, format="%(levelname)s %(name)s: %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    return asyncio.run(run(args.calibrate))


if __name__ == "__main__":
    sys.exit(main())
