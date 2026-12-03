"""Application settings.

Secrets (``CF_ACCOUNT_ID``, ``CF_API_TOKEN``) come from the repo-root ``.env``. The path is
resolved from this file, so it loads the same way whatever the working directory is.
Model IDs are pinned here and were checked against the Workers AI catalog on 2026-12-03.
"""

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BACKEND_DIR.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=REPO_ROOT / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
        protected_namespaces=(),
    )

    cf_account_id: str = ""
    cf_api_token: str = ""

    model_generate: str = "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
    model_embed: str = "@cf/baai/bge-m3"
    model_rerank: str = "@cf/baai/bge-reranker-base"

    # Minimum top rerank score (raw logit) before the model is asked to answer; below it the
    # answer is "not found". Set by `uv run python -m app.eval --calibrate`, which rewrites
    # the value on the next line.
    not_found_threshold: float = 0.0014

    data_dir: Path = REPO_ROOT / "data"
    eval_dir: Path = REPO_ROOT / "eval"
    cache_dir: Path = BACKEND_DIR / ".cache"

    @property
    def cloudflare_configured(self) -> bool:
        return bool(self.cf_account_id.strip() and self.cf_api_token.strip())


settings = Settings()
