"""LangSmith tracing for LangGraph / LangChain runs (visualize at smith.langchain.com)."""

from __future__ import annotations

import os
from dataclasses import dataclass
from typing import Optional


@dataclass(frozen=True)
class LangSmithSettings:
    enabled: bool
    api_key: str
    project: str
    endpoint: Optional[str]


def _truthy(name: str) -> bool:
    return os.getenv(name, "").strip().lower() in ("1", "true", "yes", "on")


def configure_langsmith() -> LangSmithSettings:
    """Enable LangSmith tracing via env (call once after loading .env).

    Set in .env:
      LANGCHAIN_TRACING_V2=true
      LANGCHAIN_API_KEY=lsv2_pt_...   (or LANGSMITH_API_KEY)
      LANGCHAIN_PROJECT=feed-social-agent

    Or shorthand: FEED_LANGSMITH=1 plus LANGSMITH_API_KEY.
    """
    api_key = (
        os.getenv("LANGCHAIN_API_KEY", "").strip()
        or os.getenv("LANGSMITH_API_KEY", "").strip()
    )

    enabled = _truthy("LANGCHAIN_TRACING_V2") or _truthy("LANGSMITH_TRACING")
    if _truthy("FEED_LANGSMITH") and api_key:
        enabled = True

    project = (
        os.getenv("LANGCHAIN_PROJECT", "").strip()
        or os.getenv("LANGSMITH_PROJECT", "").strip()
        or "feed-social-agent"
    )
    endpoint = (
        os.getenv("LANGCHAIN_ENDPOINT", "").strip()
        or os.getenv("LANGSMITH_ENDPOINT", "").strip()
        or None
    )

    if enabled and not api_key:
        print(
            "[LangSmith] Tracing requested but no LANGCHAIN_API_KEY / LANGSMITH_API_KEY — disabled.",
        )
        enabled = False

    if api_key and not enabled:
        print(
            "[LangSmith] LANGSMITH_API_KEY is set but tracing is OFF. "
            "Add FEED_LANGSMITH=1 or LANGCHAIN_TRACING_V2=true to .env",
        )

    if enabled:
        os.environ["LANGCHAIN_TRACING_V2"] = "true"
        os.environ["LANGSMITH_TRACING"] = "true"
        os.environ["LANGCHAIN_API_KEY"] = api_key
        os.environ["LANGSMITH_API_KEY"] = api_key
        os.environ["LANGCHAIN_PROJECT"] = project
        os.environ["LANGSMITH_PROJECT"] = project
        if endpoint:
            os.environ["LANGCHAIN_ENDPOINT"] = endpoint
        try:
            from langsmith import utils as ls_utils

            if ls_utils.tracing_is_enabled():
                print(f"[LangSmith] Tracing ON → project={project!r} (https://smith.langchain.com)")
        except Exception:
            print(f"[LangSmith] Tracing ON → project={project!r} (https://smith.langchain.com)")

    return LangSmithSettings(
        enabled=enabled,
        api_key=api_key,
        project=project,
        endpoint=endpoint,
    )


def run_config(
    thread_id: str,
    *,
    extra_metadata: Optional[dict] = None,
) -> dict:
    """LangGraph invoke config with thread + LangSmith-friendly run name."""
    metadata = {"thread_id": thread_id}
    if extra_metadata:
        metadata.update(extra_metadata)
    return {
        "configurable": {"thread_id": thread_id},
        "metadata": metadata,
        "run_name": f"feed-agent-{thread_id[:12]}",
        "tags": ["feed", "social-multi-agent"],
    }
