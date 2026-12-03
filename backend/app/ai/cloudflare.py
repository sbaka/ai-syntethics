"""Cloudflare Workers AI client: generate, embed and rerank.

Every model call in the project goes through this module. It POSTs to
``https://api.cloudflare.com/client/v4/accounts/{CF_ACCOUNT_ID}/ai/run/{model}``.

REST envelope (all models)::

    {"result": {...}, "success": true, "errors": [], "messages": []}

Model I/O shapes, checked against developers.cloudflare.com/workers-ai on 2026-12-03:

``@cf/meta/llama-3.3-70b-instruct-fp8-fast`` (text generation, 24k-token context)
    in:  {"messages": [{"role": "system"|"user"|"assistant", "content": str}, ...],
          "temperature": float (default 0.6, we send 0), "max_tokens": int (default 256),
          "response_format": {"type": "json_schema", "json_schema": <JSON Schema>}  # optional}
    out: {"response": str, "usage": {...}, "tool_calls": [...]}
         In JSON mode ``response`` can arrive already parsed (an object), so it is
         re-serialised to a string here. JSON mode does not guarantee the schema is met.

``@cf/baai/bge-m3`` (text embeddings, 1024 dimensions, 60k-token context)
    in:  {"text": str | list[str]}
    out: {"shape": [n, 1024], "data": [[float, ...], ...]}  # one vector per input, in order

``@cf/baai/bge-reranker-base`` (reranker)
    in:  {"query": str, "contexts": [{"text": str}, ...], "top_k": int (optional)}
    out: {"response": [{"id": int, "score": float}, ...]}
         ``id`` is the index into ``contexts``. Scores are raw logits; a sigmoid maps them
         to [0, 1]. Order is not documented as sorted, so we sort by score descending.
"""

import asyncio
import json
import logging
import time
from functools import lru_cache
from typing import Any

import httpx

from app.config import Settings, settings

logger = logging.getLogger(__name__)

API_BASE = "https://api.cloudflare.com/client/v4/accounts"
TIMEOUT_S = 60.0
BACKOFF_S = (1, 2, 4, 8)  # one wait per retry, so up to 5 attempts in total
EMBED_BATCH = 50


class CloudflareNotConfigured(Exception):
    """CF_ACCOUNT_ID / CF_API_TOKEN are missing, or Cloudflare rejected them."""


class ModelResponseError(Exception):
    """The model call failed or returned something we can't use."""


def _retryable(status: int) -> bool:
    return status == 429 or status >= 500


class CloudflareAI:
    def __init__(self, config: Settings = settings) -> None:
        self._config = config
        self._client: httpx.AsyncClient | None = None

    def _http(self) -> httpx.AsyncClient:
        if not self._config.cloudflare_configured:
            raise CloudflareNotConfigured("Cloudflare credentials not configured")
        if self._client is None:
            self._client = httpx.AsyncClient(
                base_url=f"{API_BASE}/{self._config.cf_account_id.strip()}/ai/run/",
                headers={"Authorization": f"Bearer {self._config.cf_api_token.strip()}"},
                timeout=TIMEOUT_S,
            )
        return self._client

    async def aclose(self) -> None:
        if self._client is not None:
            await self._client.aclose()
            self._client = None

    async def _run(self, model: str, payload: dict[str, Any]) -> Any:
        """POST to a model and return the envelope's ``result``.

        Retries 429/5xx and network errors with 1, 2, 4, 8 s backoff. Logs model, status
        and latency only, never the payload or the response body.
        """
        client = self._http()
        for attempt in range(len(BACKOFF_S) + 1):
            last_try = attempt == len(BACKOFF_S)
            start = time.perf_counter()
            try:
                resp = await client.post(model, json=payload)
            except httpx.TransportError as exc:
                ms = round((time.perf_counter() - start) * 1000)
                logger.warning("model=%s status=%s ms=%d", model, type(exc).__name__, ms)
                if last_try:
                    raise ModelResponseError(f"{model}: network error") from exc
                await asyncio.sleep(BACKOFF_S[attempt])
                continue

            ms = round((time.perf_counter() - start) * 1000)
            logger.info("model=%s status=%d ms=%d", model, resp.status_code, ms)

            if resp.status_code in (401, 403):
                raise CloudflareNotConfigured("Cloudflare credentials not configured")
            if _retryable(resp.status_code) and not last_try:
                await asyncio.sleep(BACKOFF_S[attempt])
                continue
            if resp.status_code != 200:
                raise ModelResponseError(f"{model}: HTTP {resp.status_code}")

            try:
                body = resp.json()
            except ValueError as exc:
                raise ModelResponseError(f"{model}: response is not JSON") from exc
            if not isinstance(body, dict) or not body.get("success") or "result" not in body:
                raise ModelResponseError(f"{model}: unsuccessful response")
            return body["result"]

        raise AssertionError("unreachable")  # pragma: no cover

    async def generate(
        self,
        messages: list[dict[str, str]],
        json_schema: dict[str, Any] | None = None,
        max_tokens: int = 1500,
    ) -> str:
        """Run the chat model at temperature 0 and return its text (JSON text in JSON mode)."""
        payload: dict[str, Any] = {
            "messages": messages,
            "temperature": 0,
            "max_tokens": max_tokens,
        }
        if json_schema is not None:
            payload["response_format"] = {"type": "json_schema", "json_schema": json_schema}

        result = await self._run(self._config.model_generate, payload)
        response = result.get("response") if isinstance(result, dict) else None
        if isinstance(response, str):
            return response
        if json_schema is not None and isinstance(response, dict | list):
            return json.dumps(response)
        raise ModelResponseError(f"{self._config.model_generate}: missing response text")

    async def embed(self, texts: list[str]) -> list[list[float]]:
        """Embed texts in batches of at most 50. Returns one vector per input, in order."""
        model = self._config.model_embed
        vectors: list[list[float]] = []
        for i in range(0, len(texts), EMBED_BATCH):
            batch = texts[i : i + EMBED_BATCH]
            result = await self._run(model, {"text": batch})
            data = result.get("data") if isinstance(result, dict) else None
            if not isinstance(data, list) or len(data) != len(batch):
                raise ModelResponseError(f"{model}: unexpected embedding output")
            vectors.extend([float(x) for x in vec] for vec in data)
        return vectors

    async def rerank(self, query: str, docs: list[str]) -> list[tuple[int, float]]:
        """Score each doc against the query. Returns (doc index, score), best first."""
        if not docs:
            return []
        model = self._config.model_rerank
        payload = {
            "query": query,
            "contexts": [{"text": d} for d in docs],
            "top_k": len(docs),
        }
        result = await self._run(model, payload)
        items = result.get("response") if isinstance(result, dict) else None
        if not isinstance(items, list):
            raise ModelResponseError(f"{model}: unexpected rerank output")
        try:
            scored = [(int(item["id"]), float(item["score"])) for item in items]
        except (KeyError, TypeError, ValueError) as exc:
            raise ModelResponseError(f"{model}: unexpected rerank output") from exc
        if any(not 0 <= idx < len(docs) for idx, _ in scored):
            raise ModelResponseError(f"{model}: rerank index out of range")
        return sorted(scored, key=lambda pair: pair[1], reverse=True)


@lru_cache(maxsize=1)
def get_ai() -> CloudflareAI:
    """FastAPI dependency: the process-wide client."""
    return CloudflareAI()
