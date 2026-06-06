"""Create approved post via feed API."""

from __future__ import annotations

from typing import Any

from social_multi_agent.adapters.feed_http import FeedApiError
from social_multi_agent.domain.identities import get_identity
from social_multi_agent.domain.state import GraphState
from social_multi_agent.domain.usage import ActionKind
from social_multi_agent.ports.feed_api import FeedApiPort
from social_multi_agent.services.identity_picker import IdentityPicker
from social_multi_agent.services.long_term_memory import LongTermMemory
from social_multi_agent.services.short_term_memory import ShortTermMemory


class PostPersistenceService:
    def __init__(
        self,
        api: FeedApiPort,
        picker: IdentityPicker,
        short_term: ShortTermMemory,
        long_term: LongTermMemory,
    ) -> None:
        self._api = api
        self._picker = picker
        self._short_term = short_term
        self._long_term = long_term

    def run(self, state: GraphState) -> dict[str, Any]:
        body = (state.get("post_body") or "").strip()
        if not body:
            return {
                "error_message": "create_post: missing post_body",
                "workflow_status": "insert_failed",
            }

        author_id = state.get("assigned_author_id") or ""
        author = get_identity(author_id)
        if not author.api_key:
            return {
                "error_message": f"create_post: set {author.api_key_env}",
                "workflow_status": "insert_failed",
            }

        if state.get("inject_failure") == "api_401":
            return {
                "error_message": "Injected API 401 Unauthorized (teaching demo)",
                "workflow_status": "insert_failed",
            }

        try:
            result = self._api.create_post(bearer=author.api_key, body=body)
        except FeedApiError as exc:
            return {
                "error_message": str(exc),
                "workflow_status": "insert_failed",
            }

        post_id = result.get("id")
        self._picker.record(ActionKind.POST, author.id)
        thread_id = state.get("thread_id") or "default"
        if post_id:
            self._long_term.put_session(thread_id, "last_post_id", {"id": str(post_id)})

        print(f"[Create Post] {author.email} post_id={post_id}")

        return {
            "post_id": post_id,
            "price_entry_id": post_id,
            "insert_result": result,
            "workflow_status": "posted",
            **self._short_term.patch(
                state,
                agent="create_post",
                content=f"Posted as {author.display_name}: {body[:120]}",
            ),
        }
