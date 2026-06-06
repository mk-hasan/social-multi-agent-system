"""Human-in-the-loop gate — pause after validation for instructor approval."""

from __future__ import annotations

from typing import Any

from social_multi_agent.domain.state import GraphState
from social_multi_agent.lib.agent_events import emit_agent_event
from social_multi_agent.services.short_term_memory import ShortTermMemory


class HitlGateService:
    def __init__(self, short_term: ShortTermMemory, db: Any = None) -> None:
        self._short_term = short_term
        self._db = db

    def run(self, state: GraphState) -> dict[str, Any]:
        body = (state.get("post_body") or "").strip()
        thread_id = state.get("thread_id") or "default"
        emit_agent_event(
            self._db,
            thread_id=thread_id,
            agent="hitl_gate",
            event_type="hitl_pending",
            status="warning",
            message="Awaiting human approval before publish",
            payload={
                "postBody": body[:500],
                "authorId": state.get("assigned_author_id"),
                "commenterId": state.get("assigned_commenter_id"),
                "likerId": state.get("assigned_liker_id"),
                "topic": state.get("topic"),
            },
        )
        return {
            "workflow_status": "awaiting_hitl",
            "quality_passed": True,
            **self._short_term.patch(
                state,
                agent="hitl_gate",
                content=f"HITL: draft held for approval — {body[:120]}",
            ),
        }
