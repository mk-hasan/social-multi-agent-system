"""Comment + like engagement via feed API."""

from __future__ import annotations

from typing import Any

from social_multi_agent.adapters.feed_http import FeedApiError
from social_multi_agent.domain.identities import get_identity
from social_multi_agent.domain.state import GraphState
from social_multi_agent.domain.usage import ActionKind
from social_multi_agent.lib.post_quality_gate import assess_comment_quality
from social_multi_agent.ports.feed_api import FeedApiPort
from social_multi_agent.ports.llm import LlmPort
from social_multi_agent.services.identity_picker import IdentityPicker
from social_multi_agent.services.short_term_memory import ShortTermMemory

COMMENT_SYSTEM = (
    "Write one short, friendly comment on this English-language feed post. "
    "English ONLY — no Bengali/Bangla, Hindi, or any other language. "
    "Match the commenter's persona. Casual tone, max 200 chars."
)


class EngagementService:
    def __init__(
        self,
        api: FeedApiPort,
        llm: LlmPort,
        picker: IdentityPicker,
        short_term: ShortTermMemory,
    ) -> None:
        self._api = api
        self._llm = llm
        self._picker = picker
        self._short_term = short_term

    def _post_id(self, state: GraphState) -> str | None:
        pid = state.get("post_id") or state.get("price_entry_id")
        return str(pid) if pid else None

    def comment(self, state: GraphState) -> dict[str, Any]:
        post_id = self._post_id(state)
        if not post_id:
            return {"workflow_status": "comment_skipped", "error_message": "No post_id"}

        identity = get_identity(state["assigned_commenter_id"])
        if not identity.api_key:
            print(f"[Commenter] skip — set {identity.api_key_env}")
            return {"workflow_status": "comment_skipped"}

        post_body = state.get("post_body") or ""
        topic = state.get("topic") or ""
        body = self._llm.complete_text(
            system=COMMENT_SYSTEM,
            user=(
                f"{identity.persona_block()}\n\n"
                f"Topic: {topic}\nPost: {post_body}\n\n"
                f"Write a comment as {identity.display_name}:"
            ),
            max_chars=500,
            temperature=0.85,
        ).strip()
        if not body or not assess_comment_quality(body).passed:
            body = "Nice post — thanks for sharing!"

        try:
            res = self._api.create_comment(
                bearer=identity.api_key,
                post_id=post_id,
                body=body,
            )
            self._picker.record(ActionKind.COMMENT, identity.id)
            cid = res.get("commentId")
            print(f"[Commenter] {identity.email} → {cid}")
            return {
                "workflow_status": "commented",
                "insert_result": {**(state.get("insert_result") or {}), "comment": res},
                **self._short_term.patch(
                    state,
                    agent="commenter",
                    content=f"{identity.display_name} commented: {body[:120]}",
                ),
            }
        except FeedApiError as exc:
            return {
                "workflow_status": "comment_failed",
                "error_message": str(exc),
            }
        except Exception as exc:
            return {"workflow_status": "comment_failed", "error_message": str(exc)}

    def like(self, state: GraphState) -> dict[str, Any]:
        post_id = self._post_id(state)
        if not post_id:
            return {"workflow_status": "like_skipped"}

        identity = get_identity(state["assigned_liker_id"])
        if not identity.api_key:
            print(f"[Liker] skip — set {identity.api_key_env}")
            return {"workflow_status": "like_skipped"}

        try:
            res = self._api.toggle_like(bearer=identity.api_key, post_id=post_id)
            self._picker.record(ActionKind.LIKE, identity.id)
            print(f"[Liker] {identity.email} liked={res.get('liked')} count={res.get('count')}")
            return {
                "workflow_status": "liked",
                "insert_result": {**(state.get("insert_result") or {}), "like": res},
                **self._short_term.patch(
                    state,
                    agent="liker",
                    content=f"{identity.display_name} liked post {post_id}",
                ),
            }
        except FeedApiError as exc:
            return {"workflow_status": "like_failed", "error_message": str(exc)}
        except Exception as exc:
            return {"workflow_status": "like_failed", "error_message": str(exc)}
