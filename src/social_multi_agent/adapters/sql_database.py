"""SQLite database: long-term memory, identity usage, thread message log."""

from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from social_multi_agent.domain.usage import ActionKind, RoleUsageStats


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _format_dt(dt: datetime) -> str:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat()


def _parse_dt(raw: Optional[str]) -> Optional[datetime]:
    if not raw:
        return None
    try:
        return datetime.fromisoformat(raw.replace("Z", "+00:00"))
    except ValueError:
        return None


def _ns_key(namespace: Tuple[str, ...]) -> str:
    return json.dumps(list(namespace), ensure_ascii=False)


class AgentDatabase:
    """Thread-safe SQLite access for agent memory tables."""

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

    def __init__(self, path: Path) -> None:
        self._path = path
        self._path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._conn = sqlite3.connect(str(self._path), check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        with self._lock:
            self._conn.executescript(self.SCHEMA)
            self._conn.commit()

    @property
    def backend(self) -> str:
        return "sqlite"

    @property
    def path(self) -> Path:
        return self._path

    def connection(self) -> sqlite3.Connection:
        return self._conn

    # --- identity usage (long-term) ---

    def get_identity_stats(self, kind: ActionKind, user_id: str) -> RoleUsageStats:
        with self._lock:
            row = self._conn.execute(
                """
                SELECT use_count, last_used_at FROM identity_usage
                WHERE action_kind = ? AND user_id = ?
                """,
                (kind.value, user_id),
            ).fetchone()
        if not row:
            return RoleUsageStats()
        return RoleUsageStats(
            count=int(row["use_count"]),
            last_at=_parse_dt(row["last_used_at"]),
        )

    def record_identity_use(self, kind: ActionKind, user_id: str) -> None:
        now = _format_dt(_utc_now())
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO identity_usage (action_kind, user_id, use_count, last_used_at)
                VALUES (?, ?, 1, ?)
                ON CONFLICT(action_kind, user_id) DO UPDATE SET
                    use_count = use_count + 1,
                    last_used_at = excluded.last_used_at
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
                last_at=_parse_dt(row["last_used_at"]),
            )
        return out

    def reset_identity_usage(self) -> None:
        with self._lock:
            self._conn.execute("DELETE FROM identity_usage")
            self._conn.commit()

    def migrate_identity_json(self, json_path: Path) -> int:
        """Import legacy identity_usage.json if SQL table is empty."""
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
                    last_at=_parse_dt(row.get("last_at")),
                )
                if stats.count <= 0 and stats.last_at is None:
                    continue
                with self._lock:
                    self._conn.execute(
                        """
                        INSERT INTO identity_usage
                            (action_kind, user_id, use_count, last_used_at)
                        VALUES (?, ?, ?, ?)
                        """,
                        (
                            kind.value,
                            user_id,
                            stats.count,
                            _format_dt(stats.last_at) if stats.last_at else None,
                        ),
                    )
                migrated += 1
        with self._lock:
            self._conn.commit()
        return migrated

    # --- long-term key-value (LangGraph store backing) ---

    def ltm_put(
        self,
        namespace: Tuple[str, ...],
        key: str,
        value: Optional[dict[str, Any]],
    ) -> None:
        ns = _ns_key(namespace)
        with self._lock:
            if value is None:
                self._conn.execute(
                    "DELETE FROM long_term_memory WHERE namespace = ? AND memory_key = ?",
                    (ns, key),
                )
            else:
                now = _format_dt(_utc_now())
                self._conn.execute(
                    """
                    INSERT INTO long_term_memory
                        (namespace, memory_key, value_json, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?)
                    ON CONFLICT(namespace, memory_key) DO UPDATE SET
                        value_json = excluded.value_json,
                        updated_at = excluded.updated_at
                    """,
                    (ns, key, json.dumps(value, ensure_ascii=False), now, now),
                )
            self._conn.commit()

    def ltm_get(self, namespace: Tuple[str, ...], key: str) -> Optional[dict[str, Any]]:
        ns = _ns_key(namespace)
        with self._lock:
            row = self._conn.execute(
                """
                SELECT value_json, created_at, updated_at FROM long_term_memory
                WHERE namespace = ? AND memory_key = ?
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
            if not _namespace_matches_prefix(ns_tuple, namespace_prefix):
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
        p = _ns_key(prefix)
        with self._lock:
            rows = self._conn.execute(
                "SELECT DISTINCT namespace FROM long_term_memory WHERE namespace LIKE ?",
                (p + "%",),
            ).fetchall()
        return [tuple(json.loads(r["namespace"])) for r in rows]

    # --- short-term thread messages (SQL mirror of GraphState.messages) ---

    def append_thread_message(
        self,
        thread_id: str,
        *,
        role: str,
        content: str,
        agent_name: Optional[str] = None,
    ) -> int:
        now = _format_dt(_utc_now())
        with self._lock:
            seq_row = self._conn.execute(
                "SELECT COALESCE(MAX(seq), -1) + 1 AS next_seq FROM thread_messages WHERE thread_id = ?",
                (thread_id,),
            ).fetchone()
            seq = int(seq_row["next_seq"])
            self._conn.execute(
                """
                INSERT INTO thread_messages
                    (thread_id, seq, role, agent_name, content, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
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
                WHERE thread_id = ?
                ORDER BY seq DESC
                LIMIT ?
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

    # --- category node id cache (node_key from CSV → API cuid) ---

    def category_id_cache_count(self) -> int:
        with self._lock:
            row = self._conn.execute(
                "SELECT COUNT(*) AS c FROM category_id_cache"
            ).fetchone()
        return int(row["c"]) if row else 0

    def upsert_category_id_cache(self, mapping: dict[str, str]) -> int:
        now = _format_dt(_utc_now())
        with self._lock:
            for node_key, node_id in mapping.items():
                self._conn.execute(
                    """
                    INSERT INTO category_id_cache (node_key, category_node_id, synced_at)
                    VALUES (?, ?, ?)
                    ON CONFLICT(node_key) DO UPDATE SET
                        category_node_id = excluded.category_node_id,
                        synced_at = excluded.synced_at
                    """,
                    (node_key, node_id, now),
                )
            self._conn.commit()
        return len(mapping)

    def get_category_node_id(self, node_key: str) -> str | None:
        with self._lock:
            row = self._conn.execute(
                "SELECT category_node_id FROM category_id_cache WHERE node_key = ?",
                (node_key,),
            ).fetchone()
        return str(row["category_node_id"]) if row else None

    # --- URL dedup (cross-run) ---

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
                FROM url_submissions WHERE source_url = ?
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
        now = _format_dt(_utc_now())
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO url_submissions
                    (source_url, price_entry_id, workflow_status, run_id, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(source_url) DO UPDATE SET
                    price_entry_id = COALESCE(excluded.price_entry_id, price_entry_id),
                    workflow_status = excluded.workflow_status,
                    run_id = COALESCE(excluded.run_id, run_id),
                    updated_at = excluded.updated_at
                """,
                (key, price_entry_id, workflow_status, run_id, now, now),
            )
            self._conn.commit()

    # --- Job queue ---

    def enqueue_job(
        self,
        job_id: str,
        job_type: str,
        payload: dict[str, Any],
        *,
        thread_id: str | None = None,
        max_attempts: int = 3,
    ) -> None:
        now = _format_dt(_utc_now())
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO agent_jobs
                    (id, job_type, payload_json, status, attempts, max_attempts,
                     thread_id, created_at, updated_at)
                VALUES (?, ?, ?, 'pending', 0, ?, ?, ?, ?)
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
        now = _format_dt(_utc_now())
        with self._lock:
            row = self._conn.execute(
                """
                SELECT id, job_type, payload_json, attempts, max_attempts, thread_id
                FROM agent_jobs
                WHERE status = 'pending' AND attempts < max_attempts
                AND (
                  json_extract(payload_json, '$.run_after') IS NULL
                  OR json_extract(payload_json, '$.run_after') <= ?
                )
                ORDER BY created_at ASC
                LIMIT 1
                """,
                (now,),
            ).fetchone()
            if not row:
                return None
            self._conn.execute(
                """
                UPDATE agent_jobs
                SET status = 'running', attempts = attempts + 1,
                    started_at = ?, updated_at = ?
                WHERE id = ?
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
        now = _format_dt(_utc_now())
        with self._lock:
            self._conn.execute(
                """
                UPDATE agent_jobs
                SET status = ?, error_message = ?, result_json = ?,
                    run_id = COALESCE(?, run_id),
                    finished_at = ?, updated_at = ?
                WHERE id = ?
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
        now = _format_dt(_utc_now())
        with self._lock:
            row = self._conn.execute(
                "SELECT attempts, max_attempts FROM agent_jobs WHERE id = ?",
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
                SET status = ?, error_message = ?, updated_at = ?,
                    finished_at = CASE WHEN ? = 'failed' THEN ? ELSE finished_at END
                WHERE id = ?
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
        now = _format_dt(_utc_now())
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO agent_events
                    (id, thread_id, run_id, agent, event_type, status, message,
                     payload_json, from_agent, to_agent, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
                    WHERE created_at > ?
                    ORDER BY created_at ASC
                    LIMIT ?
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
                    LIMIT ?
                    """,
                    (limit,),
                ).fetchall()
                rows = list(reversed(rows))
        return [self._row_to_event(dict(row)) for row in rows]

    def list_agent_jobs(self, *, limit: int = 30) -> List[dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT id, job_type, status, payload_json, attempts, max_attempts,
                       thread_id, error_message, created_at, started_at, finished_at
                FROM agent_jobs
                ORDER BY created_at DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()
        out: List[dict[str, Any]] = []
        for row in rows:
            r = dict(row)
            payload = json.loads(r["payload_json"]) if r["payload_json"] else {}
            out.append(
                {
                    "id": r["id"],
                    "jobType": r["job_type"],
                    "status": r["status"],
                    "payload": payload,
                    "attempts": int(r["attempts"]),
                    "maxAttempts": int(r["max_attempts"]),
                    "threadId": r["thread_id"],
                    "errorMessage": r["error_message"],
                    "createdAt": r["created_at"],
                    "startedAt": r["started_at"],
                    "finishedAt": r["finished_at"],
                }
            )
        return out

    @staticmethod
    def _row_to_event(row: dict[str, Any]) -> dict[str, Any]:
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


def _namespace_matches_prefix(
    namespace: Tuple[str, ...], prefix: Tuple[str, ...]
) -> bool:
    if len(namespace) < len(prefix):
        return False
    return namespace[: len(prefix)] == prefix
