"""Sanitize workflow state for terminal JSON."""

from __future__ import annotations

import copy
from typing import Any

_OMIT_BY_DEFAULT = frozenset({"rendered_html"})
_TRUNCATE_KEYS: dict[str, int] = {
    "post_body": 400,
    "body": 300,
    "content": 500,
}


def _truncate_str(value: str, limit: int) -> str:
    if len(value) <= limit:
        return value
    return value[:limit] + f"... ({len(value)} chars total)"


def sanitize_for_display(
    state: dict[str, Any],
    *,
    verbose: bool = False,
    html_preview: int = 0,
) -> dict[str, Any]:
    out = copy.deepcopy(state)
    for key in _OMIT_BY_DEFAULT:
        if key in out and isinstance(out[key], str) and not verbose:
            out[key] = f"<omitted {len(out[key])} chars>"

    def walk(obj: Any) -> Any:
        if isinstance(obj, dict):
            result: dict[str, Any] = {}
            for k, v in obj.items():
                if k in _TRUNCATE_KEYS and isinstance(v, str):
                    result[k] = _truncate_str(v, _TRUNCATE_KEYS[k])
                else:
                    result[k] = walk(v)
            return result
        if isinstance(obj, list):
            return [walk(x) for x in obj]
        return obj

    walked = walk(out)
    return walked if isinstance(walked, dict) else out


def print_workflow_summary(state: dict[str, Any]) -> None:
    status = state.get("workflow_status") or "?"
    topic = state.get("topic") or ""
    post_id = state.get("post_id") or state.get("price_entry_id")
    body = (state.get("post_body") or "")[:80]
    err = state.get("error_message")
    parts = [f"status={status}"]
    if topic:
        parts.append(f"topic={topic[:60]!r}")
    if body:
        parts.append(f"post={body!r}")
    if post_id:
        parts.append(f"post_id={post_id}")
    if err:
        parts.append(f"error={err[:120]}")
    print(" | ".join(parts))
