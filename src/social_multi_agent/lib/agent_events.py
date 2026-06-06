"""Real-time agent event stream for live dashboard visualization."""

from __future__ import annotations

import uuid
from typing import Any

from social_multi_agent.domain.identities import get_identity
from social_multi_agent.domain.state import GraphState
from social_multi_agent.lib.structured_log import get_run_id, get_thread_id

PIPELINE_ORDER: tuple[str, ...] = (
    "coordinator",
    "topic_source",
    "post_composer",
    "validator",
    "create_post",
    "commenter",
    "liker",
)

PIPELINE_EDGES: tuple[tuple[str, str], ...] = (
    ("coordinator", "topic_source"),
    ("topic_source", "post_composer"),
    ("post_composer", "validator"),
    ("validator", "create_post"),
    ("validator", "post_composer"),
    ("create_post", "commenter"),
    ("commenter", "liker"),
)

AGENT_LABELS: dict[str, str] = {
    "coordinator": "Coordinator",
    "topic_source": "Topic",
    "post_composer": "Composer",
    "validator": "Validator",
    "create_post": "Publisher",
    "commenter": "Commenter",
    "liker": "Liker",
    "discard": "Discard",
    "worker": "Worker",
    "engage": "Engage",
}


def emit_agent_event(
    db: Any,
    *,
    thread_id: str | None = None,
    run_id: str | None = None,
    agent: str,
    event_type: str,
    status: str = "info",
    message: str = "",
    payload: dict[str, Any] | None = None,
    from_agent: str | None = None,
    to_agent: str | None = None,
) -> str | None:
    if not hasattr(db, "append_agent_event"):
        return None
    event_id = str(uuid.uuid4())
    db.append_agent_event(
        event_id,
        thread_id=thread_id or get_thread_id() or "",
        run_id=run_id or get_run_id(),
        agent=agent,
        event_type=event_type,
        status=status,
        message=message,
        payload=payload,
        from_agent=from_agent,
        to_agent=to_agent,
    )
    return event_id


def _identity_handles(state: GraphState) -> dict[str, str]:
    out: dict[str, str] = {}
    for key, label in (
        ("assigned_author_id", "author"),
        ("assigned_commenter_id", "commenter"),
        ("assigned_liker_id", "liker"),
    ):
        uid = state.get(key) or ""
        if uid:
            try:
                out[label] = get_identity(str(uid)).handle
            except KeyError:
                pass
    return out


def summarize_node_result(agent: str, state: GraphState, result: dict[str, Any]) -> str:
    ws = result.get("workflow_status") or ""
    if agent == "coordinator":
        handles = _identity_handles({**state, **result})
        parts = [f"@{h}" for h in handles.values()]
        return f"Assigned {', '.join(parts)}" if parts else "Roles assigned"
    if agent == "topic_source":
        return f"Topic: {(result.get('topic') or state.get('topic') or '')[:80]}"
    if agent == "post_composer":
        body = (result.get("post_body") or "")[:100]
        return f"Draft: {body}" if body else "Composing…"
    if agent == "validator":
        ok = result.get("quality_passed")
        fb = (result.get("validator_feedback") or "")[:80]
        return f"{'Approved' if ok else 'Rejected'}: {fb}"
    if agent == "create_post":
        pid = result.get("post_id")
        return f"Published post {pid}" if pid else ws
    if agent == "commenter":
        return "Comment posted" if result.get("workflow_status") == "commented" else ws
    if agent == "liker":
        return "Liked post" if ws == "liked" else ws
    if result.get("error_message"):
        return str(result["error_message"])[:120]
    return ws or "Done"


def node_status(result: dict[str, Any]) -> str:
    if result.get("error_message"):
        return "error"
    ws = result.get("workflow_status") or ""
    if ws in ("validation_failed", "compose_failed"):
        return "warning"
    if ws in ("insert_failed", "discarded", "comment_failed", "like_failed"):
        return "error"
    return "success"
