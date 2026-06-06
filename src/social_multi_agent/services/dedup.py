"""Idempotent insert guard: skip URLs already submitted by this agent."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from social_multi_agent.adapters.sql_database import AgentDatabase
from social_multi_agent.lib.structured_log import log_event
import logging


@dataclass(frozen=True)
class DedupCheckResult:
    skip: bool
    reason: str | None = None
    existing_price_entry_id: str | None = None


class UrlDedupService:
    def __init__(self, db: AgentDatabase) -> None:
        self._db = db

    def check(self, source_url: str) -> DedupCheckResult:
        row = self._db.find_url_submission(source_url)
        if not row:
            return DedupCheckResult(skip=False)
        entry_id = row.get("price_entry_id")
        status = row.get("workflow_status") or "unknown"
        if status in ("inserted", "liked", "duplicate_skip"):
            log_event(
                logging.INFO,
                "dedup_skip",
                url=source_url,
                prior_status=status,
                price_entry_id=entry_id,
            )
            return DedupCheckResult(
                skip=True,
                reason=f"URL already submitted ({status})",
                existing_price_entry_id=str(entry_id) if entry_id else None,
            )
        return DedupCheckResult(skip=False)

    def record(
        self,
        source_url: str,
        *,
        workflow_status: str,
        price_entry_id: str | None = None,
        run_id: str | None = None,
    ) -> None:
        self._db.record_url_submission(
            source_url,
            workflow_status=workflow_status,
            price_entry_id=price_entry_id,
            run_id=run_id,
        )
