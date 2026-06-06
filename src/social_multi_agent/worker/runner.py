"""Job queue worker — compose posts and cross-user engagement."""

from __future__ import annotations

import logging
import os
import time
from datetime import datetime, timezone
from typing import Any

from social_multi_agent.config.tracing import run_config
from social_multi_agent.container import build_container
from social_multi_agent.domain.state import GraphState
from social_multi_agent.graph.builder import compile_workflow
from social_multi_agent.lib.structured_log import (
    bind_context,
    configure_logging,
    get_run_id,
    log_event,
    new_run_id,
)
from social_multi_agent.lib.agent_events import emit_agent_event
from social_multi_agent.worker.jobs import schedule_cross_engagement


def _in_quiet_hours() -> bool:
    spec = os.getenv("FEED_QUIET_HOURS", "").strip()
    if not spec or "-" not in spec:
        return False
    try:
        start_s, end_s = spec.split("-", 1)
        start_h, end_h = int(start_s), int(end_s)
        hour = datetime.now(timezone.utc).hour
        if start_h <= end_h:
            return start_h <= hour < end_h
        return hour >= start_h or hour < end_h
    except ValueError:
        return False


def _invoke_compose_graph(
    container,
    *,
    thread_id: str,
    topic: str,
    payload: dict[str, Any] | None = None,
) -> dict[str, Any]:
    p = payload or {}
    author_id = str(p.get("author_id") or "").strip()
    initial: GraphState = {
        "thread_id": thread_id,
        "messages": [],
        "topic": topic,
        "post_body": "",
        "assigned_author_id": author_id,
        "assigned_commenter_id": "",
        "assigned_liker_id": "",
        "validator_feedback": "",
        "quality_passed": False,
        "retry_count": 0,
    }
    if p.get("room"):
        initial["room"] = str(p["room"])
    if p.get("debate"):
        initial["debate"] = True
    if p.get("hitl") or p.get("demo_hitl"):
        initial["hitl"] = True
    if p.get("inject_failure"):
        initial["inject_failure"] = str(p["inject_failure"])
    if p.get("cohort"):
        initial["cohort"] = str(p["cohort"])
    app = compile_workflow(container)
    config = run_config(thread_id)
    final = app.invoke(initial, config=config)
    return dict(final) if isinstance(final, dict) else {"result": final}


def process_one_job(container=None) -> bool:
    """Claim and run one pending job. Returns False if queue empty."""
    configure_logging()
    c = container or build_container()
    job = c.db.claim_next_job()
    if not job:
        return False

    job_id = job["id"]
    job_type = job["job_type"]
    run_id = new_run_id()
    bind_context(run_id=run_id, thread_id=job.get("thread_id"))

    log_event(
        logging.INFO,
        "job_started",
        job_id=job_id,
        job_type=job["job_type"],
        attempt=job["attempts"],
    )
    emit_agent_event(
        c.db,
        thread_id=job.get("thread_id") or job_id,
        run_id=run_id,
        agent="worker",
        event_type="job_started",
        status="active",
        message=f"Job {job_type} started",
        payload={"jobId": job_id, "jobType": job_type, "attempt": job["attempts"]},
    )

    try:
        payload = job["payload"]
        failed = False
        final: dict[str, Any] = {}

        if job_type == "engage_post":
            final = c.feed_engagement.run(payload)
            status = final.get("workflow_status") or "engaged"
            failed = bool(final.get("comment_error") or final.get("like_error"))
        elif job_type == "publish_hitl":
            thread_id = job.get("thread_id") or job_id
            state: GraphState = {
                "thread_id": thread_id,
                "messages": [],
                "topic": str(payload.get("topic") or ""),
                "post_body": str(payload.get("post_body") or ""),
                "assigned_author_id": str(payload.get("author_id") or ""),
                "assigned_commenter_id": str(payload.get("commenter_id") or ""),
                "assigned_liker_id": str(payload.get("liker_id") or ""),
                "validator_feedback": "",
                "quality_passed": True,
                "retry_count": 0,
            }
            post_res = c.post_persistence.run(state)
            state = {**state, **post_res}
            if post_res.get("post_id"):
                comment_res = c.engagement.comment(state)
                state = {**state, **comment_res}
                like_res = c.engagement.like(state)
                final = {**state, **like_res}
            else:
                final = state
            status = final.get("workflow_status") or "published"
            failed = status in ("insert_failed",)
            emit_agent_event(
                c.db,
                thread_id=thread_id,
                run_id=run_id,
                agent="worker",
                event_type="hitl_approved",
                status="success" if not failed else "error",
                message="Human approved — post published",
                payload={"postId": final.get("post_id")},
            )
        elif job_type == "compose_post":
            demo_fast = bool(payload.get("demo_fast") or payload.get("demoFast"))
            if _in_quiet_hours() and not demo_fast:
                c.db.finish_job(
                    job_id,
                    status="completed",
                    result={"workflow_status": "quiet_hours_skipped"},
                    run_id=run_id,
                )
                emit_agent_event(
                    c.db,
                    thread_id=job.get("thread_id") or job_id,
                    run_id=run_id,
                    agent="worker",
                    event_type="quiet_hours",
                    status="info",
                    message="Compose skipped — quiet hours (set demo_fast to override)",
                    payload={"jobId": job_id},
                )
                return True
            topic = str(payload.get("topic") or "")
            final = _invoke_compose_graph(
                c,
                thread_id=job.get("thread_id") or job_id,
                topic=topic,
                payload=payload,
            )
            status = final.get("workflow_status") or "unknown"
            failed = status in (
                "discarded",
                "insert_failed",
                "compose_failed",
                "insert_rejected",
            )
            if status == "awaiting_hitl":
                failed = False
            if not failed and final.get("post_id"):
                author_id = final.get("assigned_author_id") or ""
                demo_fast = bool(payload.get("demo_fast") or payload.get("demoFast"))
                cross_jobs = schedule_cross_engagement(
                    c.db,
                    post_id=str(final["post_id"]),
                    post_body=str(final.get("post_body") or ""),
                    author_id=str(author_id),
                    demo_fast=demo_fast,
                )
                if cross_jobs:
                    log_event(
                        logging.INFO,
                        "cross_engagement_scheduled",
                        post_id=final.get("post_id"),
                        jobs=len(cross_jobs),
                    )
                    emit_agent_event(
                        c.db,
                        thread_id=job.get("thread_id") or job_id,
                        run_id=run_id,
                        agent="worker",
                        event_type="cross_engagement_scheduled",
                        status="info",
                        message=f"Scheduled {len(cross_jobs)} delayed engagement job(s)",
                        payload={"postId": final.get("post_id"), "jobIds": cross_jobs},
                    )
        else:
            raise ValueError(f"Unknown job_type: {job_type!r}")

        c.db.finish_job(
            job_id,
            status="failed" if failed else "completed",
            result=final,
            error_message=final.get("error_message") if failed else None,
            run_id=run_id,
        )
        log_event(
            logging.INFO,
            "job_completed",
            job_id=job_id,
            workflow_status=status,
            post_id=final.get("post_id"),
        )
        emit_agent_event(
            c.db,
            thread_id=job.get("thread_id") or job_id,
            run_id=run_id,
            agent="worker",
            event_type="job_completed",
            status="error" if failed else "success",
            message=f"Job {job_type} {'failed' if failed else 'completed'}",
            payload={
                "jobId": job_id,
                "jobType": job_type,
                "workflowStatus": status,
                "postId": final.get("post_id"),
            },
        )
    except Exception as exc:
        c.db.requeue_job_failed(job_id, str(exc))
        emit_agent_event(
            c.db,
            thread_id=job.get("thread_id") or job_id,
            run_id=get_run_id(),
            agent="worker",
            event_type="job_failed",
            status="error",
            message=str(exc)[:200],
            payload={"jobId": job_id},
        )
        log_event(
            logging.ERROR,
            "job_failed",
            job_id=job_id,
            error=str(exc),
            run_id=get_run_id(),
        )
    return True


def run_worker_loop(
    *,
    poll_seconds: float = 5.0,
    max_jobs: int | None = None,
) -> int:
    """Poll queue until empty or max_jobs reached. Returns jobs processed."""
    configure_logging()
    container = build_container()
    processed = 0
    while True:
        if max_jobs is not None and processed >= max_jobs:
            break
        if not process_one_job(container):
            if max_jobs is not None:
                break
            time.sleep(poll_seconds)
            continue
        processed += 1
    log_event(logging.INFO, "worker_loop_done", processed=processed)
    return processed


__all__ = ["process_one_job", "run_worker_loop"]
