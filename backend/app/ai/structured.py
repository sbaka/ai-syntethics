"""Structured (JSON) generation with one retry, shared by the Q&A and note pipelines."""

import json
import logging
from collections.abc import Callable
from typing import Any

from app.ai.cloudflare import CloudflareAI, ModelResponseError

logger = logging.getLogger(__name__)

RETRY_PROMPT = "Return only valid JSON matching the schema"


def _decode[T](raw: str, parse: Callable[[Any], T | None]) -> T | None:
    try:
        data = json.loads(raw)
    except (TypeError, ValueError):
        return None
    return parse(data)


async def generate_json[T](
    ai: CloudflareAI,
    messages: list[dict[str, str]],
    schema: dict[str, Any],
    parse: Callable[[Any], T | None],
    label: str,
    max_tokens: int = 1500,
) -> T:
    """Call the model in JSON mode and return ``parse(decoded_reply)``.

    ``parse`` gets the decoded JSON and returns the typed result, or None when the reply is
    the wrong shape. On invalid JSON or a None result, the model is asked once more with
    ``RETRY_PROMPT``; a second failure raises ModelResponseError. ``label`` prefixes the
    log line and the error message; ``max_tokens`` caps each reply. Reply text is never logged.
    """
    raw = await ai.generate(messages, json_schema=schema, max_tokens=max_tokens)
    parsed = _decode(raw, parse)
    if parsed is not None:
        return parsed
    logger.warning("%s: invalid JSON from model, retrying once", label)
    retry = [
        *messages,
        {"role": "assistant", "content": raw},
        {"role": "user", "content": RETRY_PROMPT},
    ]
    parsed = _decode(await ai.generate(retry, json_schema=schema, max_tokens=max_tokens), parse)
    if parsed is None:
        raise ModelResponseError(f"{label}: model returned invalid JSON twice")
    return parsed
