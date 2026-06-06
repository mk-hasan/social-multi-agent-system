"""Memory types for short- and long-term agent state."""

from __future__ import annotations

from typing import List, TypedDict

from typing_extensions import NotRequired


class TurnMessage(TypedDict):
    """One turn in the multi-agent conversation (short-term memory)."""

    role: str
    content: str
    name: NotRequired[str]


def merge_messages(
    existing: List[TurnMessage],
    updates: List[TurnMessage],
) -> List[TurnMessage]:
    """LangGraph reducer: append conversation turns."""
    return list(existing or []) + list(updates or [])


# Long-term namespace prefixes (LangGraph store + SQL)
NS_APP = ("app",)
NS_IDENTITIES = ("identities",)
NS_SESSION = "session"
