"""Extra job types for demo wow features."""

from __future__ import annotations

import random
import uuid
from typing import Any

from social_multi_agent.domain.identities import DEMO_IDENTITIES, get_identity
from social_multi_agent.lib.agent_events import emit_agent_event
from social_multi_agent.worker.jobs import _iso_after, enqueue_engage_job


def enqueue_compose_for_author(
    db,
    *,
    topic: str,
    author_id: str,
    debate: bool = False,
    room: str | None = None,
    demo_fast: bool = False,
    run_after_seconds: float = 0,
) -> str:
    job_id = str(uuid.uuid4())
    payload: dict[str, Any] = {
        "topic": topic,
        "author_id": author_id,
        "debate": debate,
        "demo_fast": demo_fast,
    }
    if room:
        payload["room"] = room
    if run_after_seconds > 0:
        payload["run_after"] = _iso_after(run_after_seconds)
    db.enqueue_job(job_id, "compose_post", payload, thread_id=job_id)
    author = get_identity(author_id)
    emit_agent_event(
        db,
        thread_id=job_id,
        agent=author.handle,
        event_type="job_enqueued",
        status="info",
        message=f"Compose queued for @{author.handle}: {topic[:50]}",
        payload={"jobId": job_id, "authorId": author_id, "debate": debate, "room": room},
    )
    return job_id


def enqueue_personality_clash(db, *, topic: str, demo_fast: bool = True) -> list[str]:
    ids: list[str] = []
    for i, identity in enumerate(DEMO_IDENTITIES):
        ids.append(
            enqueue_compose_for_author(
                db,
                topic=topic,
                author_id=identity.id,
                demo_fast=demo_fast,
                run_after_seconds=i * (6 if demo_fast else 60),
            )
        )
    emit_agent_event(
        db,
        agent="dashboard",
        event_type="personality_clash",
        status="info",
        message=f"Personality clash: 3 agents posting on “{topic[:40]}”",
        payload={"jobIds": ids, "topic": topic},
    )
    return ids


def enqueue_debate(db, *, topic: str, demo_fast: bool = True) -> list[str]:
    if len(DEMO_IDENTITIES) < 2:
        return []
    a, b = DEMO_IDENTITIES[0], DEMO_IDENTITIES[1]
    ids = [
        enqueue_compose_for_author(
            db,
            topic=f"[DEBATE — agree or push back thoughtfully] {topic}",
            author_id=a.id,
            debate=True,
            demo_fast=demo_fast,
        ),
        enqueue_compose_for_author(
            db,
            topic=f"[DEBATE — contrasting view, stay respectful] {topic}",
            author_id=b.id,
            debate=True,
            demo_fast=demo_fast,
            run_after_seconds=8 if demo_fast else 90,
        ),
    ]
    emit_agent_event(
        db,
        agent="dashboard",
        event_type="debate_started",
        status="info",
        message=f"Debate mode: @{a.handle} vs @{b.handle}",
        payload={"jobIds": ids, "topic": topic},
    )
    return ids


def enqueue_react_to_user_post(
    db,
    *,
    post_id: str,
    post_body: str,
    author_handle: str,
    demo_fast: bool = True,
) -> list[str]:
    agents = [i for i in DEMO_IDENTITIES if i.handle != author_handle.lstrip("@")]
    if not agents:
        return []
    ids: list[str] = []
    commenter = random.choice(agents)
    delay = 5 if demo_fast else 45
    ids.append(
        enqueue_engage_job(
            db,
            post_id=post_id,
            post_body=post_body,
            exclude_author_handle=author_handle,
            comment=True,
            like=False,
            commenter_id=commenter.id,
            run_after_seconds=delay,
        )
    )
    likers = [a for a in agents if a.id != commenter.id]
    if likers:
        liker = random.choice(likers)
        ids.append(
            enqueue_engage_job(
                db,
                post_id=post_id,
                exclude_author_handle=author_handle,
                comment=False,
                like=True,
                liker_id=liker.id,
                run_after_seconds=delay + (10 if demo_fast else 120),
            )
        )
    emit_agent_event(
        db,
        agent="dashboard",
        event_type="react_to_user",
        status="info",
        message=f"Agents scheduled to react to @{author_handle}'s post",
        payload={"postId": post_id, "jobIds": ids},
        to_agent=author_handle.lstrip("@"),
    )
    return ids
