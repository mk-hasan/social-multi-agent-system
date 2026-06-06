"""Application settings (12-factor: environment only)."""

from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from social_multi_agent.config.llm_config import LlmSettings, resolve_llm_settings

_load_dotenv_early = None


def _ensure_dotenv() -> None:
    global _load_dotenv_early
    if _load_dotenv_early is None:
        _load_dotenv()
        _load_dotenv_early = True


def default_database_url() -> str:
    raw = (
        os.getenv("FEED_DATABASE_URL", "").strip()
        or os.getenv("DATABASE_URL", "").strip()
    )
    if raw:
        return raw
    use_sqlite = os.getenv("FEED_USE_SQLITE", "").strip().lower() in ("1", "true", "yes")
    if use_sqlite:
        return ""
    return "postgresql://feed:feed@localhost:5433/agent"


def default_sql_database_path() -> Path:
    raw = os.getenv("FEED_SQL_DATABASE", "").strip()
    if raw:
        return Path(raw).expanduser()
    root = Path(__file__).resolve().parents[3]
    return root / ".agent_data" / "agent.db"


def default_usage_path() -> Path:
    raw = os.getenv("FEED_IDENTITY_USAGE_FILE", "").strip()
    if raw:
        return Path(raw).expanduser()
    root = Path(__file__).resolve().parents[3]
    return root / ".agent_data" / "identity_usage.json"


def _load_dotenv() -> None:
    try:
        from dotenv import load_dotenv

        root = Path(__file__).resolve().parents[3]
        load_dotenv(root / ".env")
    except ImportError:
        pass


@dataclass(frozen=True)
class Settings:
    app_url: str
    llm: LlmSettings
    default_topic: str
    max_compose_retries: int
    database_url: str
    sql_database_path: Path
    identity_usage_file: Path

    @property
    def uses_postgres(self) -> bool:
        return bool(self.database_url)

    @classmethod
    def from_env(cls) -> Settings:
        _ensure_dotenv()
        from social_multi_agent.config.tracing import configure_langsmith

        configure_langsmith()
        app_url = (
            os.getenv("FEED_APP_URL") or "http://localhost:3001"
        ).rstrip("/")
        max_retries = os.getenv("FEED_MAX_COMPOSE_RETRIES", "3")
        return cls(
            app_url=app_url,
            llm=resolve_llm_settings(),
            default_topic=os.getenv("FEED_TOPIC", "").strip(),
            max_compose_retries=int(max_retries),
            database_url=default_database_url(),
            sql_database_path=default_sql_database_path(),
            identity_usage_file=default_usage_path(),
        )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings.from_env()
