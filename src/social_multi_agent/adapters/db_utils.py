"""Shared helpers for agent SQL backends (SQLite + Postgres)."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any, Optional, Tuple


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def format_dt(dt: datetime) -> str:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat()


def parse_dt(raw: Optional[str]) -> Optional[datetime]:
    if not raw:
        return None
    try:
        return datetime.fromisoformat(raw.replace("Z", "+00:00"))
    except ValueError:
        return None


def ns_key(namespace: Tuple[str, ...]) -> str:
    return json.dumps(list(namespace), ensure_ascii=False)


def namespace_matches_prefix(
    namespace: Tuple[str, ...], prefix: Tuple[str, ...]
) -> bool:
    if len(namespace) < len(prefix):
        return False
    return namespace[: len(prefix)] == prefix
