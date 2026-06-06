#!/usr/bin/env python3
"""CLI entrypoint: python -m social_multi_agent or feed-agent."""

from __future__ import annotations

import argparse
import json
import os
import sys
import uuid

from social_multi_agent.config.settings import get_settings
from social_multi_agent.config.tracing import run_config
from social_multi_agent.container import build_container
from social_multi_agent.graph.builder import compile_workflow
from social_multi_agent.domain.state import GraphState
from social_multi_agent.lib.cli_output import print_workflow_summary, sanitize_for_display
from social_multi_agent.lib.structured_log import bind_context, configure_logging, new_run_id

FAIL_STATUSES = frozenset(
    {"discarded", "insert_failed", "compose_failed", "insert_rejected"}
)


def _check_prereqs(dry_run: bool) -> None:
    settings = get_settings()
    if not settings.llm.api_key and settings.llm.provider != "ollama":
        print(
            f"ERROR: LLM API key not set for provider {settings.llm.provider!r}. "
            "Set LLM_API_KEY, DEEPSEEK_API_KEY, OPENAI_API_KEY, GEMINI_API_KEY, etc.",
            file=sys.stderr,
        )
        sys.exit(1)
    print(f"[LLM] Using {settings.llm.label}")
    if dry_run:
        return
    container = build_container(settings)
    try:
        print(f"[OK] Feed health: {container.api.health()}")
    except Exception as exc:
        print(
            f"WARN: cannot reach {settings.app_url}/api/v1/health — {exc}",
            file=sys.stderr,
        )


def _resolve_thread_id(explicit: str | None) -> str:
    return (
        (explicit or "").strip()
        or os.getenv("FEED_THREAD_ID", "").strip()
        or str(uuid.uuid4())
    )


def _initial_state(
    *,
    thread_id: str,
    topic: str | None,
    settings,
) -> GraphState:
    return {
        "thread_id": thread_id,
        "messages": [],
        "topic": (topic or settings.default_topic or "").strip(),
        "post_body": "",
        "assigned_author_id": "",
        "assigned_commenter_id": "",
        "assigned_liker_id": "",
        "validator_feedback": "",
        "quality_passed": False,
        "retry_count": 0,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Feed social multi-agent")
    parser.add_argument("--topic", help="Post topic for the composer")
    parser.add_argument("--dry-run", action="store_true", help="Stop after topic_source")
    parser.add_argument("--thread-id", help="Conversation thread id")
    parser.add_argument("--say", help="User message appended to thread memory")
    parser.add_argument("--resume", action="store_true", help="Resume checkpoint")
    parser.add_argument("--reset-identity-usage", action="store_true")
    parser.add_argument("--show-identity-usage", action="store_true")
    parser.add_argument("--enqueue", action="store_true", help="Enqueue compose_post job")
    parser.add_argument("--enqueue-engage", action="store_true", help="Enqueue engage_post job")
    parser.add_argument("--worker", action="store_true", help="Run job worker loop")
    parser.add_argument("--worker-once", action="store_true", help="Process one job")
    parser.add_argument("--worker-poll", type=float, default=5.0, help="Worker poll seconds")
    parser.add_argument("--worker-max", type=int, default=None, help="Max jobs per worker run")
    parser.add_argument("--json-only", action="store_true")
    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Include full post_body in JSON output",
    )
    args = parser.parse_args()

    configure_logging()
    settings = get_settings()

    if args.reset_identity_usage or args.show_identity_usage:
        container = build_container(settings)
        if args.reset_identity_usage:
            container.identity_usage.reset()
            print(f"Cleared identity usage ({container.db.backend})")
        if args.show_identity_usage:
            snap = container.identity_usage.snapshot()
            print(json.dumps(snap, ensure_ascii=False, indent=2, default=str))
        if not args.topic and not args.dry_run and not args.enqueue and not args.enqueue_engage:
            if args.reset_identity_usage or args.show_identity_usage:
                return

    if args.worker or args.worker_once:
        from social_multi_agent.worker.runner import process_one_job, run_worker_loop

        if args.worker_once:
            ok = process_one_job(build_container(settings))
            print("Processed one job" if ok else "Queue empty")
            return
        n = run_worker_loop(poll_seconds=args.worker_poll, max_jobs=args.worker_max)
        print(f"Worker done: {n} job(s)")
        return

    if args.enqueue or args.enqueue_engage:
        from social_multi_agent.worker.jobs import enqueue_compose_job, enqueue_engage_job

        container = build_container(settings)
        if args.enqueue:
            topic = (args.topic or settings.default_topic or "What's worth sharing today?").strip()
            job_id = enqueue_compose_job(container.db, topic=topic)
            print(f"Enqueued compose_post job {job_id} topic={topic!r}")
        if args.enqueue_engage:
            job_id = enqueue_engage_job(container.db, comment=True, like=True)
            print(f"Enqueued engage_post job {job_id}")
        if not args.topic and not args.dry_run:
            return

    _check_prereqs(args.dry_run)

    thread_id = _resolve_thread_id(args.thread_id)
    config = run_config(thread_id)
    bind_context(run_id=new_run_id(), thread_id=thread_id)

    initial = _initial_state(
        thread_id=thread_id,
        topic=args.topic,
        settings=settings,
    )
    container = build_container(settings)

    if args.say:
        initial.update(container.short_term.patch_user(initial, args.say))

    if args.dry_run:
        state = {**initial, **container.coordinator.run(initial)}
        state = {**state, **container.topic_source.run(state)}
        display = sanitize_for_display(dict(state), verbose=args.verbose)
        if not args.json_only:
            print_workflow_summary(dict(state))
        print(json.dumps(display, ensure_ascii=False, indent=2, default=str))
        return

    if args.resume:
        app_probe = compile_workflow(container)
        prior = app_probe.get_state(config)
        if prior and prior.values:
            print(f"[Resume] thread={thread_id} checkpoint found")

    app = compile_workflow(container)
    final = app.invoke(initial, config=config)

    final_dict = dict(final) if isinstance(final, dict) else {"result": final}
    display = sanitize_for_display(final_dict, verbose=args.verbose)
    if not args.json_only:
        print_workflow_summary(final_dict)
    print(json.dumps(display, ensure_ascii=False, indent=2, default=str))

    if final_dict.get("workflow_status") in FAIL_STATUSES:
        sys.exit(1)


if __name__ == "__main__":
    main()
