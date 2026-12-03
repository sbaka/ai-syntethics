"""Print the reranked chunks for a query: ``uv run python -m app.retrieval.debug "<query>"``."""

import asyncio
import logging
import sys

from app.ai.cloudflare import CloudflareNotConfigured, ModelResponseError, get_ai
from app.record import load_visits
from app.retrieval.index import HybridIndex

NOT_CONFIGURED = (
    "Cloudflare credentials not configured. "
    "Set CF_ACCOUNT_ID and CF_API_TOKEN in the repo-root .env (see .env.example)."
)


async def run(query: str) -> int:
    ai = get_ai()
    try:
        index = HybridIndex(ai)
        await index.build(load_visits())
        for rank, hit in enumerate(await index.search(query), start=1):
            print(f"{rank}. {hit.chunk.id}  {hit.rerank_score:.4f}")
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
    if len(sys.argv) < 2 or not " ".join(sys.argv[1:]).strip():
        print('usage: python -m app.retrieval.debug "<query>"', file=sys.stderr)
        return 2
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    return asyncio.run(run(" ".join(sys.argv[1:])))


if __name__ == "__main__":
    sys.exit(main())
