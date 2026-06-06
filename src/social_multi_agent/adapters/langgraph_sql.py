"""LangGraph SQL checkpointer (short-term graph state per thread)."""

from __future__ import annotations

import sqlite3
from pathlib import Path

from langgraph.checkpoint.sqlite import SqliteSaver


def build_checkpointer(db_path: Path) -> SqliteSaver:
    """Persist full GraphState (including messages) per thread_id.

    Separate SQLite connection from AgentDatabase (same file, WAL-safe).
    """
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path.resolve()), check_same_thread=False)
    saver = SqliteSaver(conn)
    if hasattr(saver, "setup"):
        saver.setup()
    return saver
