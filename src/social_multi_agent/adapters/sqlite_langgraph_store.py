"""LangGraph BaseStore backed by SQLite long_term_memory table."""

from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone
from typing import Any, Iterable, List, Optional, Tuple

from langgraph.store.base import (
    BaseStore,
    GetOp,
    Item,
    ListNamespacesOp,
    Op,
    PutOp,
    Result,
    SearchItem,
    SearchOp,
)

from social_multi_agent.adapters.database_factory import AgentDatabaseBackend
from social_multi_agent.adapters.db_utils import parse_dt


class SqliteLangGraphStore(BaseStore):
    """Cross-session long-term memory (user/app namespaces) in SQL."""

    def __init__(self, db: AgentDatabaseBackend) -> None:
        self._db = db

    def batch(self, ops: Iterable[Op]) -> List[Result]:
        results: List[Result] = []
        for op in ops:
            if isinstance(op, GetOp):
                results.append(self._handle_get(op))
            elif isinstance(op, PutOp):
                results.append(self._handle_put(op))
            elif isinstance(op, SearchOp):
                results.append(self._handle_search(op))
            elif isinstance(op, ListNamespacesOp):
                results.append(self._handle_list_namespaces(op))
            else:
                results.append(None)
        return results

    async def abatch(self, ops: Iterable[Op]) -> List[Result]:
        return await asyncio.to_thread(self.batch, ops)

    def _handle_get(self, op: GetOp) -> Optional[Item]:
        row = self._db.ltm_get(op.namespace, op.key)
        if not row:
            return None
        return Item(
            value=row["value"],
            key=op.key,
            namespace=op.namespace,
            created_at=parse_dt(row["created_at"])
            or datetime.now(timezone.utc),
            updated_at=parse_dt(row["updated_at"])
            or datetime.now(timezone.utc),
        )

    def _handle_put(self, op: PutOp) -> None:
        self._db.ltm_put(op.namespace, op.key, op.value)
        return None

    def _handle_search(self, op: SearchOp) -> List[SearchItem]:
        rows = self._db.ltm_search_prefix(
            op.namespace_prefix, limit=op.limit, offset=op.offset
        )
        items: List[SearchItem] = []
        for row in rows:
            if op.filter and not _value_matches_filter(row["value"], op.filter):
                continue
            if op.query:
                blob = json.dumps(row["value"], ensure_ascii=False).lower()
                if op.query.lower() not in blob:
                    continue
            items.append(
                SearchItem(
                    namespace=row["namespace"],
                    key=row["key"],
                    value=row["value"],
                    created_at=parse_dt(row["created_at"])
                    or datetime.now(timezone.utc),
                    updated_at=parse_dt(row["updated_at"])
                    or datetime.now(timezone.utc),
                )
            )
        return items

    def _handle_list_namespaces(
        self, op: ListNamespacesOp
    ) -> List[Tuple[str, ...]]:
        prefix: Tuple[str, ...] = ()
        if op.match_conditions:
            for cond in op.match_conditions:
                if cond.match_type == "prefix":
                    prefix = tuple(str(p) for p in cond.path if p != "*")
        return self._db.ltm_list_namespaces(prefix)


def _value_matches_filter(value: dict[str, Any], filt: dict[str, Any]) -> bool:
    for key, expected in filt.items():
        if key not in value:
            return False
        if isinstance(expected, dict) and "$eq" in expected:
            if value[key] != expected["$eq"]:
                return False
        elif value[key] != expected:
            return False
    return True
