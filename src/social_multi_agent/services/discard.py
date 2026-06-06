"""Terminal discard when retries exhausted."""

from __future__ import annotations

from typing import Any

from social_multi_agent.domain.state import GraphState
from social_multi_agent.services.long_term_memory import LongTermMemory
from social_multi_agent.services.short_term_memory import ShortTermMemory


class DiscardService:
    def __init__(
        self, short_term: ShortTermMemory, long_term: LongTermMemory
    ) -> None:
        self._short_term = short_term
        self._long_term = long_term

    def run(self, state: GraphState) -> dict[str, Any]:
        msg = (
            state.get("error_message")
            or state.get("validator_feedback")
            or "max retries exceeded"
        )
        print(f"[Discard] {msg} (retry_count={state.get('retry_count', 0)})")
        thread_id = state.get("thread_id") or "default"
        self._long_term.remember_workflow_summary(
            thread_id,
            status="discarded",
            url=state.get("topic") or state.get("url") or "",
        )
        return {
            "workflow_status": "discarded",
            "error_message": msg,
            "quality_passed": False,
            **self._short_term.patch(state, agent="discard", content=f"Discarded: {msg}"),
        }
