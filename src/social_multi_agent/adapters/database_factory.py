"""Factory for agent persistence backend (Postgres or SQLite)."""

from __future__ import annotations

from typing import Union

from social_multi_agent.adapters.pg_database import PostgresAgentDatabase
from social_multi_agent.adapters.sql_database import AgentDatabase
from social_multi_agent.config.settings import Settings

AgentDatabaseBackend = Union[AgentDatabase, PostgresAgentDatabase]


def build_agent_database(settings: Settings) -> AgentDatabaseBackend:
    if settings.database_url:
        return PostgresAgentDatabase(settings.database_url)
    return AgentDatabase(settings.sql_database_path)


def database_label(db: AgentDatabaseBackend) -> str:
    if isinstance(db, PostgresAgentDatabase):
        return f"postgres ({db.conninfo})"
    return f"sqlite ({db.path})"
