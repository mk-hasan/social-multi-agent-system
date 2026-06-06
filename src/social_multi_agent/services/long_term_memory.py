"""Long-term memory: app- and session-scoped facts in SQL."""

from __future__ import annotations

import json
from typing import Any, List, Optional, Tuple

from social_multi_agent.adapters.sql_database import AgentDatabase
from social_multi_agent.domain.memory import NS_APP, NS_SESSION


class LongTermMemory:
    """Application-level memory across CLI sessions (backed by SQL + LangGraph store)."""

    def __init__(self, db: AgentDatabase) -> None:
        self._db = db

    def _session_ns(self, thread_id: str) -> Tuple[str, ...]:
        return (NS_SESSION, thread_id)

    def put_app(self, key: str, value: dict[str, Any]) -> None:
        self._db.ltm_put(NS_APP, key, value)

    def get_app(self, key: str) -> Optional[dict[str, Any]]:
        row = self._db.ltm_get(NS_APP, key)
        return row["value"] if row else None

    def put_session(self, thread_id: str, key: str, value: dict[str, Any]) -> None:
        self._db.ltm_put(self._session_ns(thread_id), key, value)

    def get_session(self, thread_id: str, key: str) -> Optional[dict[str, Any]]:
        row = self._db.ltm_get(self._session_ns(thread_id), key)
        return row["value"] if row else None

    def remember_crawled_url(self, thread_id: str, url: str) -> None:
        key = "recent_urls"
        existing = self.get_session(thread_id, key) or {"urls": []}
        urls: List[str] = list(existing.get("urls") or [])
        if url in urls:
            urls.remove(url)
        urls.insert(0, url)
        self.put_session(thread_id, key, {"urls": urls[:100]})

    def recent_crawled_urls(self, thread_id: str, limit: int = 30) -> List[str]:
        data = self.get_session(thread_id, "recent_urls") or {}
        return list((data.get("urls") or []))[:limit]

    def record_topic(self, thread_id: str, topic: str) -> None:
        key = "recent_topics"
        existing = self.get_session(thread_id, key) or {"topics": []}
        topics: List[str] = list(existing.get("topics") or [])
        if topic in topics:
            topics.remove(topic)
        topics.insert(0, topic)
        self.put_session(thread_id, key, {"topics": topics[:50]})

    def get_recent_topics(self, thread_id: str, limit: int = 10) -> List[str]:
        data = self.get_session(thread_id, "recent_topics") or {}
        return list((data.get("topics") or []))[:limit]

    def remember_workflow_summary(
        self,
        thread_id: str,
        *,
        status: str,
        url: str,
        price_entry_id: Optional[str] = None,
    ) -> None:
        self.put_app(
            "last_workflow",
            {
                "thread_id": thread_id,
                "status": status,
                "url": url,
                "price_entry_id": price_entry_id,
            },
        )
        history = self.get_app("workflow_history") or {"runs": []}
        runs: List[dict[str, Any]] = list(history.get("runs") or [])
        runs.insert(
            0,
            {
                "thread_id": thread_id,
                "status": status,
                "url": url,
                "price_entry_id": price_entry_id,
            },
        )
        self.put_app("workflow_history", {"runs": runs[:200]})

    def session_context_json(self, thread_id: str) -> str:
        """Compact JSON blob for LLM prompts."""
        payload = {
            "recent_urls": self.recent_crawled_urls(thread_id),
            "last_workflow": self.get_app("last_workflow"),
        }
        return json.dumps(payload, ensure_ascii=False, indent=2)
