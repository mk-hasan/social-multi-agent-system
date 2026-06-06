"""SQL-backed identity usage (long-term memory for demo-user rotation)."""

from __future__ import annotations

from typing import Dict

from social_multi_agent.adapters.sql_database import AgentDatabase
from social_multi_agent.domain.usage import ActionKind, RoleUsageStats


class SqlIdentityUsageStore:
    def __init__(self, db: AgentDatabase) -> None:
        self._db = db

    def get_stats(self, kind: ActionKind, user_id: str) -> RoleUsageStats:
        return self._db.get_identity_stats(kind, user_id)

    def record(self, kind: ActionKind, user_id: str) -> None:
        self._db.record_identity_use(kind, user_id)

    def snapshot(self) -> Dict[str, Dict[str, RoleUsageStats]]:
        return self._db.identity_usage_snapshot()

    def reset(self) -> None:
        self._db.reset_identity_usage()
