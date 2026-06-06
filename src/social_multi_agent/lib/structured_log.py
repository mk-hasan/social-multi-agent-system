"""JSON structured logs for production workers and CLI."""

from __future__ import annotations

import json
import logging
import os
import sys
import time
import uuid
from contextvars import ContextVar
from typing import Any

_run_id_var: ContextVar[str | None] = ContextVar("run_id", default=None)
_thread_id_var: ContextVar[str | None] = ContextVar("thread_id", default=None)


def new_run_id() -> str:
    return str(uuid.uuid4())


def bind_context(*, run_id: str | None = None, thread_id: str | None = None) -> None:
    if run_id is not None:
        _run_id_var.set(run_id)
    if thread_id is not None:
        _thread_id_var.set(thread_id)


def get_run_id() -> str | None:
    return _run_id_var.get()


def get_thread_id() -> str | None:
    return _thread_id_var.get()


class JsonLogFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(record.created)),
            "level": record.levelname,
            "logger": record.name,
            "msg": record.getMessage(),
        }
        rid = get_run_id()
        tid = get_thread_id()
        if rid:
            payload["run_id"] = rid
        if tid:
            payload["thread_id"] = tid
        if record.exc_info:
            payload["exc"] = self.formatException(record.exc_info)
        extra = getattr(record, "extra_fields", None)
        if isinstance(extra, dict):
            payload.update(extra)
        return json.dumps(payload, ensure_ascii=False, default=str)


def configure_logging(*, json_logs: bool | None = None) -> logging.Logger:
    """Call once at process start (CLI / worker)."""
    if json_logs is None:
        json_logs = os.getenv("FEED_JSON_LOGS", "").strip().lower() in (
            "1",
            "true",
            "yes",
        )
    root = logging.getLogger("feed.agent")
    root.setLevel(
        getattr(logging, os.getenv("FEED_LOG_LEVEL", "INFO").upper(), logging.INFO)
    )
    if not root.handlers:
        handler = logging.StreamHandler(sys.stderr)
        if json_logs:
            handler.setFormatter(JsonLogFormatter())
        else:
            handler.setFormatter(
                logging.Formatter("[%(levelname)s] %(name)s: %(message)s")
            )
        root.addHandler(handler)
    return root


def log_event(level: int, event: str, **fields: Any) -> None:
    logger = configure_logging()
    record = logger.makeRecord(
        logger.name,
        level,
        "(structured)",
        0,
        event,
        (),
        None,
    )
    record.extra_fields = {"event": event, **fields}
    logger.handle(record)
