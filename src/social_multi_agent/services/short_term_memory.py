"""Short-term memory: conversation turns in LangGraph state + SQL thread log."""

from __future__ import annotations

from typing import Any, List, Optional

from social_multi_agent.adapters.sql_database import AgentDatabase
from social_multi_agent.domain.memory import TurnMessage
from social_multi_agent.domain.state import GraphState


class ShortTermMemory:
    """Append multi-turn messages to graph state; mirror to SQL for inspection."""

    def __init__(self, db: AgentDatabase) -> None:
        self._db = db

    def patch(
        self,
        state: GraphState,
        *,
        agent: str,
        content: str,
        role: str = "assistant",
    ) -> dict[str, Any]:
        thread_id = state.get("thread_id") or "default"
        self._db.append_thread_message(
            thread_id, role=role, content=content, agent_name=agent
        )
        turn: TurnMessage = {"role": role, "content": content, "name": agent}
        return {"messages": [turn]}

    def patch_user(self, state: GraphState, content: str) -> dict[str, Any]:
        thread_id = state.get("thread_id") or "default"
        self._db.append_thread_message(
            thread_id, role="user", content=content, agent_name=None
        )
        return {"messages": [{"role": "user", "content": content}]}

    def context_block(
        self,
        state: GraphState,
        *,
        max_turns: int = 12,
        header: str = "Recent conversation in this thread",
    ) -> str:
        msgs: List[TurnMessage] = list(state.get("messages") or [])
        if not msgs and state.get("thread_id"):
            msgs = self._db.load_thread_messages(state["thread_id"], limit=max_turns)
        if not msgs:
            return ""
        recent = msgs[-max_turns:]
        lines = [header + ":"]
        for m in recent:
            name = m.get("name") or m.get("role", "agent")
            lines.append(f"- {name}: {m.get('content', '')[:500]}")
        return "\n".join(lines)

    def hydrate_from_sql(self, thread_id: str) -> dict[str, Any]:
        """Load prior turns when starting a resumed thread with empty messages."""
        msgs = self._db.load_thread_messages(thread_id, limit=50)
        if not msgs:
            return {}
        return {"messages": msgs}
