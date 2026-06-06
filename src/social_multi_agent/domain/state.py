"""LangGraph shared state for feed post workflow."""

from __future__ import annotations

import operator
from typing import Annotated, Any, List, Optional, TypedDict

from typing_extensions import NotRequired

from social_multi_agent.domain.memory import TurnMessage, merge_messages


class GraphState(TypedDict):
    """Workflow state persisted per thread via SqliteSaver checkpointer."""

    thread_id: str
    messages: Annotated[List[TurnMessage], merge_messages]

    # Feed workflow
    topic: str
    room: NotRequired[str]
    debate: NotRequired[bool]
    hitl: NotRequired[bool]
    inject_failure: NotRequired[str]
    cohort: NotRequired[str]
    post_body: str
    llm_snapshot: NotRequired[dict[str, Any]]
    agent_moods: NotRequired[dict[str, str]]
    post_id: NotRequired[Optional[str]]
    assigned_author_id: str
    assigned_commenter_id: str
    assigned_liker_id: str
    validator_feedback: str
    quality_passed: bool
    retry_count: Annotated[int, operator.add]

    insert_result: NotRequired[dict[str, Any]]
    error_message: NotRequired[str]
    workflow_status: NotRequired[str]
