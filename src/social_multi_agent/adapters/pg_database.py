"""PostgreSQL database: long-term memory, identity usage, thread message log."""

from __future__ import annotations

import json
import threading
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import psycopg
from psycopg.rows import dict_row

from social_multi_agent.adapters.db_utils import (
    format_dt,
    namespace_matches_prefix,
    ns_key,
    parse_dt,
    utc_now,
)
from social_multi_agent.domain.usage import ActionKind, RoleUsageStats


class PostgresAgentDatabase:
    """Thread-safe Postgres access for agent memory tables."""

    SCHEMA = """
    CREATE TABLE IF NOT EXISTS identity_usage (
        action_kind TEXT NOT NULL,
        user_id TEXT NOT NULL,
        use_count INTEGER NOT NULL DEFAULT 0,
        last_used_at TEXT,
        PRIMARY KEY (action_kind, user_id)
    );

    CREATE TABLE IF NOT EXISTS long_term_memory (
        namespace TEXT NOT NULL,
        memory_key TEXT NOT NULL,
        value_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (namespace, memory_key)
    );

    CREATE TABLE IF NOT EXISTS thread_messages (
        thread_id TEXT NOT NULL,
        seq INTEGER NOT NULL,
        role TEXT NOT NULL,
        agent_name TEXT,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (thread_id, seq)
    );

    CREATE INDEX IF NOT EXISTS idx_ltm_namespace ON long_term_memory(namespace);
    CREATE INDEX IF NOT EXISTS idx_thread_messages_thread
        ON thread_messages(thread_id, seq);

    CREATE TABLE IF NOT EXISTS category_id_cache (
        node_key TEXT PRIMARY KEY,
        category_node_id TEXT NOT NULL,
        synced_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS url_submissions (
        source_url TEXT PRIMARY KEY,
        price_entry_id TEXT,
        workflow_status TEXT NOT NULL,
        run_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agent_jobs (
        id TEXT PRIMARY KEY,
        job_type TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        attempts INTEGER NOT NULL DEFAULT 0,
        max_attempts INTEGER NOT NULL DEFAULT 3,
        run_id TEXT,
        thread_id TEXT,
        error_message TEXT,
        result_json TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        started_at TEXT,
        finished_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_agent_jobs_status ON agent_jobs(status, created_at);

    CREATE TABLE IF NOT EXISTS agent_events (
        id TEXT PRIMARY KEY,
        thread_id TEXT NOT NULL DEFAULT '',
        run_id TEXT,
        agent TEXT NOT NULL,
        event_type TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'info',
        message TEXT NOT NULL DEFAULT '',
        payload_json TEXT,
        from_agent TEXT,
        to_agent TEXT,
        created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_agent_events_created ON agent_events(created_at DESC);
    """

    def __init__(self, conninfo: str) -> None:
        self._conninfo = conninfo
        self._lock = threading.RLock()
        self._conn = psycopg.connect(
            conninfo, autocommit=False, row_factory=dict_row
        )
        with self._lock:
            for statement in self.SCHEMA.split(";"):
                stmt = statement.strip()
                if stmt:
                    self._conn.execute(stmt)
            self._conn.commit()

    @property
    def backend(self) -> str:
        return "postgres"

    @property
    def conninfo(self) -> str:
        return self._conninfo

    @property
    def path(self) -> Path:
        """Legacy compat — SQLite checkpointer path (unused for Postgres)."""
        return Path(".agent_data/postgres-agent")

    def get_identity_stats(self, kind: ActionKind, user_id: str) -> RoleUsageStats:
        with self._lock:
            row = self._conn.execute(
                """
                SELECT use_count, last_used_at FROM identity_usage
                WHERE action_kind = %s AND user_id = %s
                """,
                (kind.value, user_id),
            ).fetchone()
        if not row:
            return RoleUsageStats()
        return RoleUsageStats(
            count=int(row["use_count"]),
            last_at=parse_dt(row["last_used_at"]),
        )

    def record_identity_use(self, kind: ActionKind, user_id: str) -> None:
        now = format_dt(utc_now())
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO identity_usage (action_kind, user_id, use_count, last_used_at)
                VALUES (%s, %s, 1, %s)
                ON CONFLICT(action_kind, user_id) DO UPDATE SET
                    use_count = identity_usage.use_count + 1,
                    last_used_at = EXCLUDED.last_used_at
                """,
                (kind.value, user_id, now),
            )
            self._conn.commit()

    def identity_usage_snapshot(self) -> Dict[str, Dict[str, RoleUsageStats]]:
        out: Dict[str, Dict[str, RoleUsageStats]] = {
            k.value: {} for k in ActionKind
        }
        with self._lock:
            rows = self._conn.execute(
                "SELECT action_kind, user_id, use_count, last_used_at FROM identity_usage"
            ).fetchall()
        for row in rows:
            out[row["action_kind"]][row["user_id"]] = RoleUsageStats(
                count=int(row["use_count"]),
                last_at=parse_dt(row["last_used_at"]),
            )
        return out

    def reset_identity_usage(self) -> None:
        with self._lock:
            self._conn.execute("DELETE FROM identity_usage")
            self._conn.commit()

    def migrate_identity_json(self, json_path: Path) -> int:
        if not json_path.is_file():
            return 0
        with self._lock:
            count = self._conn.execute(
                "SELECT COUNT(*) AS c FROM identity_usage"
            ).fetchone()["c"]
            if count:
                return 0
        try:
            raw = json.loads(json_path.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            return 0
        migrated = 0
        for kind in ActionKind:
            for user_id, row in (raw.get(kind.value) or {}).items():
                stats = RoleUsageStats(
                    count=int(row.get("count", 0)),
                    last_at=parse_dt(row.get("last_at")),
                )
                if stats.count <= 0 and stats.last_at is None:
                    continue
                with self._lock:
                    self._conn.execute(
                        """
                        INSERT INTO identity_usage
                            (action_kind, user_id, use_count, last_used_at)
                        VALUES (%s, %s, %s, %s)
                        """,
                        (
                            kind.value,
                            user_id,
                            stats.count,
                            format_dt(stats.last_at) if stats.last_at else None,
                        ),
                    )
                migrated += 1
        with self._lock:
            self._conn.commit()
        return migrated

    def ltm_put(
        self,
        namespace: Tuple[str, ...],
        key: str,
        value: Optional[dict[str, Any]],
    ) -> None:
        ns = ns_key(namespace)
        with self._lock:
            if value is None:
                self._conn.execute(
                    "DELETE FROM long_term_memory WHERE namespace = %s AND memory_key = %s",
                    (ns, key),
                )
            else:
                now = format_dt(utc_now())
                self._conn.execute(
                    """
                    INSERT INTO long_term_memory
                        (namespace, memory_key, value_json, created_at, updated_at)
                    VALUES (%s, %s, %s, %s, %s)
                    ON CONFLICT(namespace, memory_key) DO UPDATE SET
                        value_json = EXCLUDED.value_json,
                        updated_at = EXCLUDED.updated_at
                    """,
                    (ns, key, json.dumps(value, ensure_ascii=False), now, now),
                )
            self._conn.commit()

    def ltm_get(self, namespace: Tuple[str, ...], key: str) -> Optional[dict[str, Any]]:
        ns = ns_key(namespace)
        with self._lock:
            row = self._conn.execute(
                """
                SELECT value_json, created_at, updated_at FROM long_term_memory
                WHERE namespace = %s AND memory_key = %s
                """,
                (ns, key),
            ).fetchone()
        if not row:
            return None
        return {
            "value": json.loads(row["value_json"]),
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }

    def ltm_search_prefix(
        self,
        namespace_prefix: Tuple[str, ...],
        *,
        limit: int = 10,
        offset: int = 0,
    ) -> List[dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT namespace, memory_key, value_json, created_at, updated_at
                FROM long_term_memory
                ORDER BY updated_at DESC
                """
            ).fetchall()
        results: List[dict[str, Any]] = []
        for row in rows:
            ns_tuple = tuple(json.loads(row["namespace"]))
            if not namespace_matches_prefix(ns_tuple, namespace_prefix):
                continue
            results.append(
                {
                    "namespace": ns_tuple,
                    "key": row["memory_key"],
                    "value": json.loads(row["value_json"]),
                    "created_at": row["created_at"],
                    "updated_at": row["updated_at"],
                }
            )
        return results[offset : offset + limit]

    def ltm_list_namespaces(self, prefix: Tuple[str, ...]) -> List[Tuple[str, ...]]:
        p = ns_key(prefix)
        with self._lock:
            rows = self._conn.execute(
                "SELECT DISTINCT namespace FROM long_term_memory WHERE namespace LIKE %s",
                (p + "%",),
            ).fetchall()
        return [tuple(json.loads(r["namespace"])) for r in rows]

    def append_thread_message(
        self,
        thread_id: str,
        *,
        role: str,
        content: str,
        agent_name: Optional[str] = None,
    ) -> int:
        now = format_dt(utc_now())
        with self._lock:
            seq_row = self._conn.execute(
                """
                SELECT COALESCE(MAX(seq), -1) + 1 AS next_seq
                FROM thread_messages WHERE thread_id = %s
                """,
                (thread_id,),
            ).fetchone()
            seq = int(seq_row["next_seq"])
            self._conn.execute(
                """
                INSERT INTO thread_messages
                    (thread_id, seq, role, agent_name, content, created_at)
                VALUES (%s, %s, %s, %s, %s, %s)
                """,
                (thread_id, seq, role, agent_name, content, now),
            )
            self._conn.commit()
        return seq

    def load_thread_messages(
        self, thread_id: str, *, limit: int = 50
    ) -> List[dict[str, str]]:
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT role, agent_name, content FROM thread_messages
                WHERE thread_id = %s
                ORDER BY seq DESC
                LIMIT %s
                """,
                (thread_id, limit),
            ).fetchall()
        rows = list(reversed(rows))
        out: List[dict[str, str]] = []
        for row in rows:
            msg: dict[str, str] = {"role": row["role"], "content": row["content"]}
            if row["agent_name"]:
                msg["name"] = row["agent_name"]
            out.append(msg)
        return out

    def category_id_cache_count(self) -> int:
        with self._lock:
            row = self._conn.execute(
                "SELECT COUNT(*) AS c FROM category_id_cache"
            ).fetchone()
        return int(row["c"]) if row else 0

    def upsert_category_id_cache(self, mapping: dict[str, str]) -> int:
        now = format_dt(utc_now())
        with self._lock:
            for node_key, node_id in mapping.items():
                self._conn.execute(
                    """
                    INSERT INTO category_id_cache (node_key, category_node_id, synced_at)
                    VALUES (%s, %s, %s)
                    ON CONFLICT(node_key) DO UPDATE SET
                        category_node_id = EXCLUDED.category_node_id,
                        synced_at = EXCLUDED.synced_at
                    """,
                    (node_key, node_id, now),
                )
            self._conn.commit()
        return len(mapping)

    def get_category_node_id(self, node_key: str) -> str | None:
        with self._lock:
            row = self._conn.execute(
                "SELECT category_node_id FROM category_id_cache WHERE node_key = %s",
                (node_key,),
            ).fetchone()
        return str(row["category_node_id"]) if row else None

    @staticmethod
    def normalize_source_url(url: str) -> str:
        return (url or "").strip().split("#")[0].rstrip("/")

    def find_url_submission(self, source_url: str) -> dict[str, Any] | None:
        key = self.normalize_source_url(source_url)
        if not key:
            return None
        with self._lock:
            row = self._conn.execute(
                """
                SELECT source_url, price_entry_id, workflow_status, run_id, created_at
                FROM url_submissions WHERE source_url = %s
                """,
                (key,),
            ).fetchone()
        if not row:
            return None
        return dict(row)

    def record_url_submission(
        self,
        source_url: str,
        *,
        workflow_status: str,
        price_entry_id: str | None = None,
        run_id: str | None = None,
    ) -> None:
        key = self.normalize_source_url(source_url)
        if not key:
            return
        now = format_dt(utc_now())
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO url_submissions
                    (source_url, price_entry_id, workflow_status, run_id, created_at, updated_at)
                VALUES (%s, %s, %s, %s, %s, %s)
                ON CONFLICT(source_url) DO UPDATE SET
                    price_entry_id = COALESCE(EXCLUDED.price_entry_id, url_submissions.price_entry_id),
                    workflow_status = EXCLUDED.workflow_status,
                    run_id = COALESCE(EXCLUDED.run_id, url_submissions.run_id),
                    updated_at = EXCLUDED.updated_at
                """,
                (key, price_entry_id, workflow_status, run_id, now, now),
            )
            self._conn.commit()

    def enqueue_job(
        self,
        job_id: str,
        job_type: str,
        payload: dict[str, Any],
        *,
        thread_id: str | None = None,
        max_attempts: int = 3,
    ) -> None:
        now = format_dt(utc_now())
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO agent_jobs
                    (id, job_type, payload_json, status, attempts, max_attempts,
                     thread_id, created_at, updated_at)
                VALUES (%s, %s, %s, 'pending', 0, %s, %s, %s, %s)
                """,
                (
                    job_id,
                    job_type,
                    json.dumps(payload, ensure_ascii=False),
                    max_attempts,
                    thread_id,
                    now,
                    now,
                ),
            )
            self._conn.commit()

    def claim_next_job(self) -> dict[str, Any] | None:
        now = format_dt(utc_now())
        with self._lock:
            self._conn.execute("BEGIN")
            row = self._conn.execute(
                """
                SELECT id, job_type, payload_json, attempts, max_attempts, thread_id
                FROM agent_jobs
                WHERE status = 'pending' AND attempts < max_attempts
                AND (
                  (payload_json::jsonb)->>'run_after' IS NULL
                  OR (payload_json::jsonb->>'run_after') <= %s
                )
                ORDER BY created_at ASC
                LIMIT 1
                FOR UPDATE SKIP LOCKED
                """,
                (now,),
            ).fetchone()
            if not row:
                self._conn.execute("ROLLBACK")
                return None
            self._conn.execute(
                """
                UPDATE agent_jobs
                SET status = 'running', attempts = attempts + 1,
                    started_at = %s, updated_at = %s
                WHERE id = %s
                """,
                (now, now, row["id"]),
            )
            self._conn.commit()
        payload = json.loads(row["payload_json"])
        return {
            "id": row["id"],
            "job_type": row["job_type"],
            "payload": payload,
            "attempts": int(row["attempts"]) + 1,
            "max_attempts": int(row["max_attempts"]),
            "thread_id": row["thread_id"],
        }

    def finish_job(
        self,
        job_id: str,
        *,
        status: str,
        error_message: str | None = None,
        result: dict[str, Any] | None = None,
        run_id: str | None = None,
    ) -> None:
        now = format_dt(utc_now())
        with self._lock:
            self._conn.execute(
                """
                UPDATE agent_jobs
                SET status = %s, error_message = %s, result_json = %s,
                    run_id = COALESCE(%s, run_id),
                    finished_at = %s, updated_at = %s
                WHERE id = %s
                """,
                (
                    status,
                    error_message,
                    json.dumps(result, ensure_ascii=False) if result else None,
                    run_id,
                    now,
                    now,
                    job_id,
                ),
            )
            self._conn.commit()

    def requeue_job_failed(self, job_id: str, error_message: str) -> None:
        now = format_dt(utc_now())
        with self._lock:
            row = self._conn.execute(
                "SELECT attempts, max_attempts FROM agent_jobs WHERE id = %s",
                (job_id,),
            ).fetchone()
            if not row:
                return
            attempts = int(row["attempts"])
            max_attempts = int(row["max_attempts"])
            new_status = "pending" if attempts < max_attempts else "failed"
            self._conn.execute(
                """
                UPDATE agent_jobs
                SET status = %s, error_message = %s, updated_at = %s,
                    finished_at = CASE WHEN %s = 'failed' THEN %s ELSE finished_at END
                WHERE id = %s
                """,
                (new_status, error_message, now, new_status, now, job_id),
            )
            self._conn.commit()

    def append_agent_event(
        self,
        event_id: str,
        *,
        thread_id: str,
        run_id: str | None,
        agent: str,
        event_type: str,
        status: str,
        message: str,
        payload: dict[str, Any] | None = None,
        from_agent: str | None = None,
        to_agent: str | None = None,
    ) -> None:
        now = format_dt(utc_now())
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO agent_events
                    (id, thread_id, run_id, agent, event_type, status, message,
                     payload_json, from_agent, to_agent, created_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    event_id,
                    thread_id,
                    run_id,
                    agent,
                    event_type,
                    status,
                    message,
                    json.dumps(payload, ensure_ascii=False) if payload else None,
                    from_agent,
                    to_agent,
                    now,
                ),
            )
            self._conn.commit()

    def list_agent_events(
        self,
        *,
        since: str | None = None,
        limit: int = 100,
    ) -> List[dict[str, Any]]:
        with self._lock:
            if since:
                rows = self._conn.execute(
                    """
                    SELECT id, thread_id, run_id, agent, event_type, status, message,
                           payload_json, from_agent, to_agent, created_at
                    FROM agent_events
                    WHERE created_at > %s
                    ORDER BY created_at ASC
                    LIMIT %s
                    """,
                    (since, limit),
                ).fetchall()
            else:
                rows = self._conn.execute(
                    """
                    SELECT id, thread_id, run_id, agent, event_type, status, message,
                           payload_json, from_agent, to_agent, created_at
                    FROM agent_events
                    ORDER BY created_at DESC
                    LIMIT %s
                    """,
                    (limit,),
                ).fetchall()
                rows = list(reversed(rows))
        return [self._row_to_event(row) for row in rows]

    def list_agent_jobs(self, *, limit: int = 30) -> List[dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT id, job_type, status, payload_json, attempts, max_attempts,
                       thread_id, error_message, created_at, started_at, finished_at
                FROM agent_jobs
                ORDER BY created_at DESC
                LIMIT %s
                """,
                (limit,),
            ).fetchall()
        out: List[dict[str, Any]] = []
        for row in rows:
            payload = json.loads(row["payload_json"]) if row["payload_json"] else {}
            out.append(
                {
                    "id": row["id"],
                    "jobType": row["job_type"],
                    "status": row["status"],
                    "payload": payload,
                    "attempts": int(row["attempts"]),
                    "maxAttempts": int(row["max_attempts"]),
                    "threadId": row["thread_id"],
                    "errorMessage": row["error_message"],
                    "createdAt": row["created_at"],
                    "startedAt": row["started_at"],
                    "finishedAt": row["finished_at"],
                }
            )
        return out

    @staticmethod
    def _row_to_event(row: Any) -> dict[str, Any]:
        payload = json.loads(row["payload_json"]) if row.get("payload_json") else None
        return {
            "id": row["id"],
            "threadId": row["thread_id"],
            "runId": row["run_id"],
            "agent": row["agent"],
            "eventType": row["event_type"],
            "status": row["status"],
            "message": row["message"],
            "payload": payload,
            "fromAgent": row["from_agent"],
            "toAgent": row["to_agent"],
            "createdAt": row["created_at"],
        }
