"""Instrumented LangGraph node adapters."""

from __future__ import annotations

from typing import Any, Callable

from social_multi_agent.container import AgentContainer
from social_multi_agent.domain.state import GraphState
from social_multi_agent.lib.agent_events import (
    _identity_handles,
    emit_agent_event,
    node_status,
    summarize_node_result,
)


def _instrument_node(
    c: AgentContainer,
    agent: str,
    run: Callable[[GraphState], dict[str, Any]],
) -> Callable[[GraphState], dict[str, Any]]:
    def node(state: GraphState) -> dict[str, Any]:
        thread_id = state.get("thread_id") or "default"
        emit_agent_event(
            c.db,
            thread_id=thread_id,
            agent=agent,
            event_type="node_start",
            status="active",
            message=f"{agent} running…",
        )
        try:
            result = run(state)
            merged = {**state, **result}
            handles = _identity_handles(merged)
            payload: dict[str, Any] = {"workflowStatus": result.get("workflow_status")}
            if handles:
                payload["identities"] = handles
            if result.get("post_id"):
                payload["postId"] = result["post_id"]
            if result.get("post_body"):
                payload["preview"] = str(result["post_body"])[:160]
            if result.get("llm_snapshot"):
                payload["llmSnapshot"] = result["llm_snapshot"]
            if result.get("agent_moods"):
                payload["moods"] = result["agent_moods"]

            emit_agent_event(
                c.db,
                thread_id=thread_id,
                agent=agent,
                event_type="node_complete",
                status=node_status(result),
                message=summarize_node_result(agent, state, result),
                payload=payload,
            )

            if agent == "coordinator" and handles:
                for role, handle in handles.items():
                    emit_agent_event(
                        c.db,
                        thread_id=thread_id,
                        agent="coordinator",
                        event_type="assignment",
                        status="info",
                        message=f"Assigned {role} → @{handle}",
                        from_agent="coordinator",
                        to_agent=handle,
                        payload={"role": role, "handle": handle},
                    )
            if agent == "create_post" and handles.get("author") and result.get("post_id"):
                emit_agent_event(
                    c.db,
                    thread_id=thread_id,
                    agent=handles["author"],
                    event_type="post_created",
                    status="success",
                    message=f"@{handles['author']} published a post",
                    payload={"postId": result["post_id"], "preview": payload.get("preview")},
                    from_agent=handles["author"],
                    to_agent="feed",
                )
            if agent == "commenter" and handles.get("commenter"):
                emit_agent_event(
                    c.db,
                    thread_id=thread_id,
                    agent=handles["commenter"],
                    event_type="comment_created",
                    status=node_status(result),
                    message=f"@{handles['commenter']} commented",
                    from_agent=handles["commenter"],
                    to_agent=handles.get("author") or "feed",
                )
            if agent == "liker" and handles.get("liker"):
                emit_agent_event(
                    c.db,
                    thread_id=thread_id,
                    agent=handles["liker"],
                    event_type="like_created",
                    status=node_status(result),
                    message=f"@{handles['liker']} liked a post",
                    from_agent=handles["liker"],
                    to_agent=handles.get("author") or "feed",
                )
            return result
        except Exception as exc:
            emit_agent_event(
                c.db,
                thread_id=thread_id,
                agent=agent,
                event_type="node_error",
                status="error",
                message=str(exc)[:200],
            )
            raise

    return node


def make_coordinator_node(c: AgentContainer) -> Callable[[GraphState], dict[str, Any]]:
    return _instrument_node(c, "coordinator", c.coordinator.run)


def make_topic_source_node(c: AgentContainer) -> Callable[[GraphState], dict[str, Any]]:
    return _instrument_node(c, "topic_source", c.topic_source.run)


def make_post_composer_node(c: AgentContainer) -> Callable[[GraphState], dict[str, Any]]:
    return _instrument_node(c, "post_composer", c.post_composer.run)


def make_validator_node(c: AgentContainer) -> Callable[[GraphState], dict[str, Any]]:
    return _instrument_node(c, "validator", c.validator.run)


def make_create_post_node(c: AgentContainer) -> Callable[[GraphState], dict[str, Any]]:
    return _instrument_node(c, "create_post", c.post_persistence.run)


def make_commenter_node(c: AgentContainer) -> Callable[[GraphState], dict[str, Any]]:
    return _instrument_node(c, "commenter", c.engagement.comment)


def make_liker_node(c: AgentContainer) -> Callable[[GraphState], dict[str, Any]]:
    return _instrument_node(c, "liker", c.engagement.like)


def make_discard_node(c: AgentContainer) -> Callable[[GraphState], dict[str, Any]]:
    return _instrument_node(c, "discard", c.discard.run)


def make_hitl_gate_node(c: AgentContainer) -> Callable[[GraphState], dict[str, Any]]:
    return _instrument_node(c, "hitl_gate", c.hitl_gate.run)
