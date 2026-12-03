"""FastAPI entry point: CORS, error mapping, the health check and the startup index build."""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.ai.cloudflare import CloudflareNotConfigured, ModelResponseError, get_ai
from app.api import router
from app.config import settings
from app.record import load_visits
from app.retrieval.index import HybridIndex

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
# httpx logs every request URL (it contains the account ID); app.ai.cloudflare logs the
# model, status and latency instead.
logging.getLogger("httpx").setLevel(logging.WARNING)
logger = logging.getLogger(__name__)


async def _build_index(app: FastAPI) -> None:
    """Build the retrieval index. On failure, log it and leave the index unbuilt."""
    index = HybridIndex(get_ai())
    try:
        await index.build(load_visits())
    except CloudflareNotConfigured as exc:
        app.state.index_error = exc
        logger.warning("Retrieval index not built: Cloudflare rejected the credentials.")
    except Exception as exc:
        app.state.index_error = exc
        # ModelResponseError messages carry only the model and status; anything else is
        # logged by type so no transcript text can leak into the log.
        reason = str(exc) if isinstance(exc, ModelResponseError) else type(exc).__name__
        logger.error("Retrieval index not built: %s", reason)
    else:
        app.state.index = index
        logger.info("Retrieval index built: %d chunks", len(index.chunks))


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    app.state.index = None
    app.state.index_error = None
    if not settings.cloudflare_configured:
        logger.warning(
            "Cloudflare credentials not configured: set CF_ACCOUNT_ID and CF_API_TOKEN in .env "
            "(see .env.example). AI endpoints will return 503 until then."
        )
    else:
        await _build_index(app)
    yield
    await get_ai().aclose()


app = FastAPI(title="Clinical Notes Assistant (synthetic data)", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)


@app.exception_handler(CloudflareNotConfigured)
async def cloudflare_not_configured(
    _request: Request, _exc: CloudflareNotConfigured
) -> JSONResponse:
    return JSONResponse(
        status_code=503, content={"detail": "Cloudflare credentials not configured"}
    )


@app.exception_handler(ModelResponseError)
async def model_response_error(_request: Request, _exc: ModelResponseError) -> JSONResponse:
    return JSONResponse(status_code=502, content={"detail": "Model returned an invalid response"})


@app.get("/api/health")
async def health() -> dict[str, str | bool]:
    return {"status": "ok", "cloudflare_configured": settings.cloudflare_configured}
