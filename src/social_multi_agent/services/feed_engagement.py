"""Engage with existing feed posts (cross-user comments and likes)."""

from __future__ import annotations

import random
from datetime import datetime, timedelta, timezone
from typing import Any

from social_multi_agent.adapters.feed_http import FeedApiError
from social_multi_agent.domain.identities import DemoIdentity, get_identity
from social_multi_agent.domain.usage import ActionKind
from social_multi_agent.lib.agent_events import emit_agent_event
from social_multi_agent.lib.post_quality_gate import assess_comment_quality
from social_multi_agent.ports.feed_api import FeedApiPort
from social_multi_agent.ports.llm import LlmPort
from social_multi_agent.services.identity_picker import IdentityPicker

COMMENT_SYSTEM = (
    "Write one short, friendly reply on an English-only social feed. "
    "English ONLY. Sound like a real person. Max 200 chars. "
    "You may @mention the author by handle. "
    "Optionally reference that you remember their earlier topics if it fits naturally."
)


class FeedEngagementService:
    """Comment/like on posts authored by other users."""

    def __init__(
        self,
        api: FeedApiPort,
        llm: LlmPort,
        picker: IdentityPicker,
        db: Any = None,
    ) -> None:
        self._api = api
        self._llm = llm
        self._picker = picker
        self._db = db

    def run(self, payload: dict[str, Any]) -> dict[str, Any]:
        post_id = str(payload.get("post_id") or "").strip()
        do_comment = payload.get("comment", True)
        do_like = payload.get("like", True)
        exclude_author_handle = str(payload.get("exclude_author_handle") or "").strip()
        reply_as_author = bool(payload.get("reply_as_author"))
        reply_to_handle = str(payload.get("reply_to_handle") or "").strip()

        feed = self._api.get_feed(limit=30)
        items = feed.get("items") or []

        if post_id:
            target = next((p for p in items if p.get("id") == post_id), None)
            if not target:
                target = {"id": post_id, "body": payload.get("post_body") or "", "author": {}}
        else:
            candidates = [
                p
                for p in items
                if (p.get("author") or {}).get("handle") != exclude_author_handle
            ]
            if not candidates:
                return {"workflow_status": "engage_skipped", "error_message": "No posts to engage"}
            target = random.choice(candidates[:10])
            post_id = str(target["id"])
            scan_reason = self._scan_reason(target, candidates)
            emit_agent_event(
                self._db,
                agent="engage",
                event_type="scan_feed",
                status="info",
                message=scan_reason,
                payload={
                    "postId": post_id,
                    "pickedAuthor": (target.get("author") or {}).get("handle"),
                    "candidates": len(candidates),
                },
            )

        author = target.get("author") or {}
        post_body = str(target.get("body") or payload.get("post_body") or "")
        author_handle = str(author.get("handle") or "")
        author_name = str(author.get("displayName") or "someone")

        result: dict[str, Any] = {"post_id": post_id, "workflow_status": "engaged"}

        if do_comment:
            if reply_as_author and payload.get("author_id"):
                commenter_id = str(payload["author_id"])
            else:
                commenter_id = payload.get("commenter_id") or self._picker.pick(
                    ActionKind.COMMENT,
                    exclude=(),
                ).id
            identity = get_identity(str(commenter_id))
            if identity.api_key:
                self._emit_typing(identity.handle, post_id)
                body = self._compose_comment(
                    identity,
                    post_body,
                    author_name,
                    author_handle,
                    reply_to=reply_to_handle if reply_as_author else None,
                )
                try:
                    res = self._api.create_comment(
                        bearer=identity.api_key,
                        post_id=post_id,
                        body=body,
                    )
                    self._picker.record(ActionKind.COMMENT, identity.id)
                    result["comment"] = res
                    to_agent = reply_to_handle or author_handle or "feed"
                    emit_agent_event(
                        self._db,
                        agent=identity.handle,
                        event_type="comment_created",
                        status="success",
                        message=f"@{identity.handle} commented → @{to_agent.lstrip('@')}",
                        from_agent=identity.handle,
                        to_agent=to_agent.lstrip("@"),
                        payload={"postId": post_id, "preview": body[:120]},
                    )
                except FeedApiError as exc:
                    result["comment_error"] = str(exc)

        if do_like and not reply_as_author:
            liker_id = payload.get("liker_id") or self._picker.pick(
                ActionKind.LIKE,
                exclude=(),
            ).id
            liker = get_identity(str(liker_id))
            if liker.api_key:
                try:
                    res = self._api.toggle_like(bearer=liker.api_key, post_id=post_id)
                    self._picker.record(ActionKind.LIKE, liker.id)
                    result["like"] = res
                    emit_agent_event(
                        self._db,
                        agent=liker.handle,
                        event_type="like_created",
                        status="success",
                        message=f"@{liker.handle} liked @{author_handle or 'post'}",
                        from_agent=liker.handle,
                        to_agent=author_handle or "feed",
                        payload={"postId": post_id},
                    )
                except FeedApiError as exc:
                    result["like_error"] = str(exc)

        return result

    def _scan_reason(self, target: dict[str, Any], candidates: list) -> str:
        handle = (target.get("author") or {}).get("handle") or "someone"
        preview = str(target.get("body") or "")[:60]
        return f"Scanned {len(candidates)} posts → picked @{handle}: “{preview}…”"

    def _emit_typing(self, handle: str, post_id: str) -> None:
        until = (datetime.now(timezone.utc) + timedelta(seconds=random.randint(4, 9))).isoformat()
        emit_agent_event(
            self._db,
            agent=handle,
            event_type="typing_start",
            status="active",
            message=f"@{handle} is typing…",
            payload={"postId": post_id, "until": until},
        )

    def _compose_comment(
        self,
        identity: DemoIdentity,
        post_body: str,
        author_name: str,
        author_handle: str,
        *,
        reply_to: str | None = None,
    ) -> str:
        mention = f"@{reply_to.lstrip('@')}" if reply_to else (
            f"@{author_handle}" if author_handle else author_name
        )
        extra = (
            f"\nYou are replying to {mention}'s comment on your thread. Keep it conversational."
            if reply_to
            else ""
        )
        body = self._llm.complete_text(
            system=COMMENT_SYSTEM,
            user=(
                f"{identity.persona_block()}\n\n"
                f"Post by @{author_handle or author_name}:\n{post_body}\n"
                f"{extra}\n\n"
                f"Write your reply as {identity.display_name}:"
            ),
            max_chars=500,
            temperature=0.9,
        ).strip()
        if not body or not assess_comment_quality(body).passed:
            body = f"Interesting take, {mention} — thanks for sharing!"
        if mention.lstrip("@") not in body and random.random() > 0.4:
            body = f"{mention} {body}"
        return body[:2000]
