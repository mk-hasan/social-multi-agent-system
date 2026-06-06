"""LangGraph checkpointer (graph state per thread)."""

from __future__ import annotations

import sqlite3
from pathlib import Path
from typing import Any

from langgraph.checkpoint.sqlite import SqliteSaver

from social_multi_agent.config.settings import Settings


def build_checkpointer(settings: Settings) -> Any:
    """Persist full GraphState (including messages) per thread_id."""
    if settings.database_url:
        return _build_postgres_checkpointer(settings.database_url)
    return _build_sqlite_checkpointer(settings.sql_database_path)


def _build_sqlite_checkpointer(db_path: Path) -> SqliteSaver:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path.resolve()), check_same_thread=False)
    saver = SqliteSaver(conn)
    if hasattr(saver, "setup"):
        saver.setup()
    return saver


def _build_postgres_checkpointer(conninfo: str):
    from psycopg import Connection
    from psycopg.rows import dict_row
    from langgraph.checkpoint.postgres import PostgresSaver

    conn = Connection.connect(
        conninfo,
        autocommit=True,
        prepare_threshold=0,
        row_factory=dict_row,
    )
    saver = PostgresSaver(conn)
    saver.setup()
    return saver
