"""FastAPI entry point: CORS, error mapping and the health check."""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.ai.cloudflare import CloudflareNotConfigured, ModelResponseError, get_ai
from app.api import router
from app.config import settings

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
# httpx logs every request URL (it contains the account ID); app.ai.cloudflare logs the
# model, status and latency instead.
logging.getLogger("httpx").setLevel(logging.WARNING)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    if not settings.cloudflare_configured:
        logger.warning(
            "Cloudflare credentials not configured: set CF_ACCOUNT_ID and CF_API_TOKEN in .env "
            "(see .env.example). AI endpoints will return 503 until then."
        )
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
