"""Live check of the three Workers AI models: ``uv run python -m app.ai.smoke``."""

import asyncio
import sys

from app.ai.cloudflare import CloudflareAI, CloudflareNotConfigured, ModelResponseError

NOT_CONFIGURED = (
    "Cloudflare credentials not configured. "
    "Set CF_ACCOUNT_ID and CF_API_TOKEN in the repo-root .env (see .env.example)."
)


async def run() -> int:
    ai = CloudflareAI()
    try:
        vectors = await ai.embed(["Patient reports taking metformin twice daily."])
        print(f"embed: dimension {len(vectors[0])}")

        docs = [
            "The patient takes metformin 500 mg twice daily.",
            "The weather was sunny on the day of the visit.",
            "Blood pressure was 128/82 mmHg.",
        ]
        print(f"rerank: {await ai.rerank('Which diabetes medication is prescribed?', docs)}")

        text = await ai.generate(
            [{"role": "user", "content": "Reply with one short sentence: what is a SOAP note?"}],
            max_tokens=60,
        )
        print(f"generate: {' '.join(text.split())}")
        return 0
    except CloudflareNotConfigured:
        print(NOT_CONFIGURED)
        return 1
    except ModelResponseError as exc:
        print(f"Model call failed: {exc}")
        return 1
    finally:
        await ai.aclose()


if __name__ == "__main__":
    sys.exit(asyncio.run(run()))
