"""Hybrid index: BM25 and cosine similarity, fused with RRF, then reranked.

Chunk embeddings are cached in ``backend/.cache/embeddings.json``, keyed by
``sha256(model + text)``, so a rebuild only embeds chunks it hasn't seen. Query embeddings
are not cached.
"""

import hashlib
import json
import logging
import os
import re
from pathlib import Path

import numpy as np
import numpy.typing as npt
from fastapi import Request
from rank_bm25 import BM25Okapi

from app.ai.cloudflare import CloudflareAI, CloudflareNotConfigured, ModelResponseError, get_ai
from app.config import settings
from app.models import Chunk, ScoredChunk, Visit
from app.retrieval.chunks import chunk_visit

logger = logging.getLogger(__name__)

RRF_K = 60
FUSED_TOP = 20

Matrix = npt.NDArray[np.float32]


def tokenize(text: str) -> list[str]:
    """BM25 tokens: lowercase alphanumeric runs."""
    return re.findall(r"[a-z0-9]+", text.lower())


def _normalise(vectors: Matrix) -> Matrix:
    norms = np.linalg.norm(vectors, axis=1, keepdims=True)
    norms[norms == 0] = 1.0
    return vectors / norms


def cache_key(model: str, text: str) -> str:
    return hashlib.sha256((model + text).encode("utf-8")).hexdigest()


class EmbeddingCache:
    """A JSON file mapping ``sha256(model + text)`` to an embedding vector."""

    def __init__(self, path: Path) -> None:
        self.path = path
        self._data: dict[str, list[float]] = {}
        if path.exists():
            try:
                loaded = json.loads(path.read_text(encoding="utf-8"))
            except (OSError, ValueError):
                logger.warning("embedding cache unreadable, starting empty: %s", path)
            else:
                if isinstance(loaded, dict):
                    self._data = loaded

    def get(self, key: str) -> list[float] | None:
        return self._data.get(key)

    def put(self, key: str, vector: list[float]) -> None:
        self._data[key] = vector

    def save(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.path.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(self._data), encoding="utf-8")
        os.replace(tmp, self.path)


class HybridIndex:
    def __init__(self, ai: CloudflareAI | None = None, cache_path: Path | None = None) -> None:
        self._ai = ai or get_ai()
        self._cache_path = cache_path or settings.cache_dir / "embeddings.json"
        self.chunks: list[Chunk] = []
        self._bm25: BM25Okapi | None = None
        self._vectors: Matrix | None = None

    @property
    def ready(self) -> bool:
        return self._bm25 is not None and self._vectors is not None

    def index_lexical(self, visits: list[Visit]) -> None:
        """Chunk the visits and build the BM25 side. Needs no network."""
        self.chunks = [c for v in visits for c in chunk_visit(v)]
        self._bm25 = BM25Okapi([tokenize(c.text) for c in self.chunks])

    async def build(self, visits: list[Visit]) -> None:
        """Chunk, build BM25 and load or compute the chunk embeddings."""
        self.index_lexical(visits)
        self._vectors = None

        model = settings.model_embed
        cache = EmbeddingCache(self._cache_path)
        keys = [cache_key(model, c.text) for c in self.chunks]
        missing = [i for i, k in enumerate(keys) if cache.get(k) is None]
        logger.info(
            "embedding cache: chunks=%d hits=%d misses=%d",
            len(keys),
            len(keys) - len(missing),
            len(missing),
        )
        if missing:
            vectors = await self._ai.embed([self.chunks[i].text for i in missing])
            for i, vec in zip(missing, vectors, strict=True):
                cache.put(keys[i], vec)
            cache.save()

        rows = [cache.get(k) for k in keys]
        matrix = np.array(rows, dtype=np.float32)
        if matrix.ndim != 2 or matrix.shape[0] != len(self.chunks):
            raise ModelResponseError(f"{model}: inconsistent embedding dimensions")
        self._vectors = _normalise(matrix)

    def bm25_ranking(self, query: str, k: int) -> list[int]:
        """Chunk indices with a positive BM25 score, best first, at most ``k``."""
        if self._bm25 is None:
            raise RuntimeError("index not built")
        scores = self._bm25.get_scores(tokenize(query))
        order = np.argsort(-scores, kind="stable")[:k]
        return [int(i) for i in order if scores[i] > 0]

    async def dense_ranking(self, query: str, k: int) -> list[int]:
        """Chunk indices by cosine similarity to the query, best first, at most ``k``."""
        if self._vectors is None:
            raise RuntimeError("index not built")
        [qvec] = await self._ai.embed([query])
        q = _normalise(np.array([qvec], dtype=np.float32))[0]
        if q.shape[0] != self._vectors.shape[1]:
            raise ModelResponseError(f"{settings.model_embed}: query dimension mismatch")
        sims = self._vectors @ q
        return [int(i) for i in np.argsort(-sims, kind="stable")[:k]]

    async def search(self, query: str, k_each: int = 20, top_n: int = 6) -> list[ScoredChunk]:
        """BM25 top ``k_each`` + cosine top ``k_each`` -> RRF -> top 20 -> rerank -> top_n."""
        if not self.ready:
            raise RuntimeError("index not built")

        fused: dict[int, float] = {}
        for ranking in (self.bm25_ranking(query, k_each), await self.dense_ranking(query, k_each)):
            for rank, idx in enumerate(ranking, start=1):
                fused[idx] = fused.get(idx, 0.0) + 1.0 / (RRF_K + rank)
        candidates = sorted(fused, key=lambda i: fused[i], reverse=True)[:FUSED_TOP]

        reranked = await self._ai.rerank(query, [self.chunks[i].text for i in candidates])
        return [
            ScoredChunk(chunk=self.chunks[candidates[doc]], rerank_score=score)
            for doc, score in reranked[:top_n]
        ]


def get_index(request: Request) -> HybridIndex:
    """FastAPI dependency: the index built at startup.

    Raises ``CloudflareNotConfigured`` (503) when it couldn't be built for lack of
    credentials, and ``ModelResponseError`` (502) when the build failed for another reason.
    """
    index: HybridIndex | None = getattr(request.app.state, "index", None)
    if index is not None and index.ready:
        return index
    error = getattr(request.app.state, "index_error", None)
    if error is None or isinstance(error, CloudflareNotConfigured):
        raise CloudflareNotConfigured("Cloudflare credentials not configured")
    raise ModelResponseError("retrieval index unavailable")
