"""Job enqueue helpers with human-like delays."""

from __future__ import annotations

import random
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from social_multi_agent.domain.identities import DEMO_IDENTITIES, get_identity
from social_multi_agent.lib.agent_events import emit_agent_event


def _iso_after(seconds: float) -> str:
    return (datetime.now(timezone.utc) + timedelta(seconds=seconds)).isoformat()


def enqueue_compose_job(
    db,
    *,
    topic: str,
    thread_id: str | None = None,
    run_after_seconds: float = 0,
) -> str:
    job_id = str(uuid.uuid4())
    payload: dict[str, Any] = {"topic": topic}
    if run_after_seconds > 0:
        payload["run_after"] = _iso_after(run_after_seconds)
    db.enqueue_job(job_id, "compose_post", payload, thread_id=thread_id or job_id)
    emit_agent_event(
        db,
        thread_id=thread_id or job_id,
        agent="worker",
        event_type="job_enqueued",
        status="info",
        message=f"Compose job queued: {topic[:60]}",
        payload={"jobId": job_id, "jobType": "compose_post", "topic": topic},
    )
    return job_id


def enqueue_engage_job(
    db,
    *,
    post_id: str | None = None,
    post_body: str | None = None,
    exclude_author_handle: str | None = None,
    comment: bool = True,
    like: bool = True,
    commenter_id: str | None = None,
    liker_id: str | None = None,
    run_after_seconds: float = 0,
) -> str:
    job_id = str(uuid.uuid4())
    payload: dict[str, Any] = {
        "comment": comment,
        "like": like,
    }
    if post_id:
        payload["post_id"] = post_id
    if post_body:
        payload["post_body"] = post_body
    if exclude_author_handle:
        payload["exclude_author_handle"] = exclude_author_handle
    if commenter_id:
        payload["commenter_id"] = commenter_id
    if liker_id:
        payload["liker_id"] = liker_id
    if run_after_seconds > 0:
        payload["run_after"] = _iso_after(run_after_seconds)
    db.enqueue_job(job_id, "engage_post", payload, thread_id=job_id)
    delay_note = f" (after {int(run_after_seconds)}s)" if run_after_seconds > 0 else ""
    emit_agent_event(
        db,
        thread_id=job_id,
        agent="worker",
        event_type="job_enqueued",
        status="info",
        message=f"Engage job queued{delay_note}",
        payload={"jobId": job_id, "jobType": "engage_post", "runAfter": payload.get("run_after")},
    )
    return job_id


def schedule_cross_engagement(
    db,
    *,
    post_id: str,
    post_body: str,
    author_id: str,
    demo_fast: bool = False,
) -> list[str]:
    """Enqueue delayed engage jobs from other agents (human-like timing)."""
    author = get_identity(author_id)
    others = [i for i in DEMO_IDENTITIES if i.id != author_id]
    job_ids: list[str] = []

    if not others:
        return job_ids

    if demo_fast:
        comment_delay = random.uniform(8, 20)
        like_delay = random.uniform(15, 35)
    else:
        comment_delay = random.uniform(120, 480)
        like_delay = random.uniform(300, 900)

    commenter = random.choice(others)
    job_ids.append(
        enqueue_engage_job(
            db,
            post_id=post_id,
            post_body=post_body,
            exclude_author_handle=author.handle,
            comment=True,
            like=False,
            commenter_id=commenter.id,
            run_after_seconds=comment_delay,
        )
    )

    likers = [i for i in others if i.id != commenter.id]
    if likers:
        liker = random.choice(likers)
        job_ids.append(
            enqueue_engage_job(
                db,
                post_id=post_id,
                exclude_author_handle=author.handle,
                comment=False,
                like=True,
                liker_id=liker.id,
                run_after_seconds=like_delay,
            )
        )
        if demo_fast:
            job_ids.append(
                schedule_author_reply(
                    db,
                    post_id=post_id,
                    post_body=post_body,
                    author_id=author_id,
                    reply_to_handle=commenter.handle,
                    demo_fast=True,
                )
            )

    return job_ids


def schedule_author_reply(
    db,
    *,
    post_id: str,
    post_body: str,
    author_id: str,
    reply_to_handle: str,
    demo_fast: bool = False,
) -> str:
    """Author replies to another agent's comment."""
    author = get_identity(author_id)
    delay = random.uniform(12, 25) if demo_fast else random.uniform(180, 420)
    job_id = str(uuid.uuid4())
    payload: dict[str, Any] = {
        "post_id": post_id,
        "post_body": post_body,
        "author_id": author_id,
        "reply_to_handle": reply_to_handle,
        "reply_as_author": True,
        "comment": True,
        "like": False,
        "run_after": _iso_after(delay),
        "demo_fast": demo_fast,
    }
    db.enqueue_job(job_id, "engage_post", payload, thread_id=job_id)
    emit_agent_event(
        db,
        thread_id=job_id,
        agent=author.handle,
        event_type="reply_scheduled",
        status="info",
        message=f"@{author.handle} will reply to @{reply_to_handle}",
        from_agent=author.handle,
        to_agent=reply_to_handle.lstrip("@"),
        payload={"postId": post_id, "jobId": job_id},
    )
    return job_id
