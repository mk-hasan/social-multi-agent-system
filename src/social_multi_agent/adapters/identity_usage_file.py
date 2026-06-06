"""File-backed identity usage store (survives across CLI runs)."""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path
from threading import Lock
from typing import Dict

from social_multi_agent.domain.usage import ActionKind, RoleUsageStats


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _parse_dt(raw: str | None) -> datetime | None:
    if not raw:
        return None
    try:
        return datetime.fromisoformat(raw.replace("Z", "+00:00"))
    except ValueError:
        return None


def _format_dt(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat()


class FileIdentityUsageStore:
    """JSON file: { "posts": { "user_1": { "count": 2, "last_at": "..." } }, ... }"""

    def __init__(self, path: Path) -> None:
        self._path = path
        self._lock = Lock()
        self._path.parent.mkdir(parents=True, exist_ok=True)

    def get_stats(self, kind: ActionKind, user_id: str) -> RoleUsageStats:
        with self._lock:
            data = self._load_unlocked()
        bucket = data.get(kind.value, {})
        row = bucket.get(user_id, {})
        return RoleUsageStats(
            count=int(row.get("count", 0)),
            last_at=_parse_dt(row.get("last_at")),
        )

    def record(self, kind: ActionKind, user_id: str) -> None:
        with self._lock:
            data = self._load_unlocked()
            bucket = data.setdefault(kind.value, {})
            row = bucket.setdefault(user_id, {"count": 0, "last_at": None})
            row["count"] = int(row.get("count", 0)) + 1
            row["last_at"] = _format_dt(_utc_now())
            self._save_unlocked(data)

    def snapshot(self) -> Dict[str, Dict[str, RoleUsageStats]]:
        with self._lock:
            raw = self._load_unlocked()
        out: Dict[str, Dict[str, RoleUsageStats]] = {}
        for kind in ActionKind:
            out[kind.value] = {}
            for user_id, row in (raw.get(kind.value) or {}).items():
                out[kind.value][user_id] = RoleUsageStats(
                    count=int(row.get("count", 0)),
                    last_at=_parse_dt(row.get("last_at")),
                )
        return out

    def reset(self) -> None:
        with self._lock:
            self._save_unlocked({})

    def _load_unlocked(self) -> dict:
        if not self._path.is_file():
            return {}
        try:
            return json.loads(self._path.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            return {}

    def _save_unlocked(self, data: dict) -> None:
        tmp = self._path.with_suffix(self._path.suffix + ".tmp")
        tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
        os.replace(tmp, self._path)

