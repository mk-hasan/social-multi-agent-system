import pg from "pg";

export type AgentEvent = {
  id: string;
  threadId: string;
  runId: string | null;
  agent: string;
  eventType: string;
  status: string;
  message: string;
  payload: Record<string, unknown> | null;
  fromAgent: string | null;
  toAgent: string | null;
  createdAt: string;
};

export type ThreadMessage = {
  seq: number;
  role: string;
  agentName: string | null;
  content: string;
  createdAt: string;
};

export type ThreadSummary = {
  threadId: string;
  lastAt: string;
  eventCount: number;
};

export type AgentJob = {
  id: string;
  jobType: string;
  status: string;
  payload: Record<string, unknown>;
  attempts: number;
  maxAttempts: number;
  threadId: string | null;
  errorMessage: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
};

const globalPool = globalThis as unknown as { agentPgPool?: pg.Pool; agentSchemaReady?: Promise<void> };

/** Agent DB tables — kept in sync with Python pg_database.py SCHEMA */
const AGENT_SCHEMA = `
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
CREATE INDEX IF NOT EXISTS idx_thread_messages_thread ON thread_messages(thread_id, seq);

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
`;

function pool(): pg.Pool {
  if (!globalPool.agentPgPool) {
    const url =
      process.env.AGENT_DATABASE_URL ||
      "postgresql://feed:feed@localhost:5433/agent";
    globalPool.agentPgPool = new pg.Pool({ connectionString: url, max: 4 });
  }
  return globalPool.agentPgPool;
}

async function ensureAgentSchema(): Promise<void> {
  if (!globalPool.agentSchemaReady) {
    globalPool.agentSchemaReady = (async () => {
      const client = await pool().connect();
      try {
        await client.query(AGENT_SCHEMA);
      } finally {
        client.release();
      }
    })();
  }
  await globalPool.agentSchemaReady;
}

async function connect(): Promise<pg.PoolClient> {
  await ensureAgentSchema();
  return pool().connect();
}

function mapEvent(row: Record<string, unknown>): AgentEvent {
  let payload: Record<string, unknown> | null = null;
  if (row.payload_json && typeof row.payload_json === "string") {
    try {
      payload = JSON.parse(row.payload_json) as Record<string, unknown>;
    } catch {
      payload = null;
    }
  }
  return {
    id: String(row.id),
    threadId: String(row.thread_id ?? ""),
    runId: row.run_id ? String(row.run_id) : null,
    agent: String(row.agent),
    eventType: String(row.event_type),
    status: String(row.status),
    message: String(row.message ?? ""),
    payload,
    fromAgent: row.from_agent ? String(row.from_agent) : null,
    toAgent: row.to_agent ? String(row.to_agent) : null,
    createdAt: String(row.created_at),
  };
}

function mapJob(row: Record<string, unknown>): AgentJob {
  let payload: Record<string, unknown> = {};
  if (row.payload_json && typeof row.payload_json === "string") {
    try {
      payload = JSON.parse(row.payload_json) as Record<string, unknown>;
    } catch {
      payload = {};
    }
  }
  return {
    id: String(row.id),
    jobType: String(row.job_type),
    status: String(row.status),
    payload,
    attempts: Number(row.attempts ?? 0),
    maxAttempts: Number(row.max_attempts ?? 3),
    threadId: row.thread_id ? String(row.thread_id) : null,
    errorMessage: row.error_message ? String(row.error_message) : null,
    createdAt: String(row.created_at),
    startedAt: row.started_at ? String(row.started_at) : null,
    finishedAt: row.finished_at ? String(row.finished_at) : null,
  };
}

export async function listAgentEvents(opts?: {
  since?: string;
  threadId?: string;
  cohort?: string;
  limit?: number;
}): Promise<AgentEvent[]> {
  const limit = opts?.limit ?? 80;
  const client = await connect();
  try {
    if (opts?.threadId) {
      const res = await client.query(
        `SELECT id, thread_id, run_id, agent, event_type, status, message,
                payload_json, from_agent, to_agent, created_at
         FROM agent_events
         WHERE thread_id = $1
         ORDER BY created_at ASC
         LIMIT $2`,
        [opts.threadId, limit],
      );
      return res.rows.map(mapEvent);
    }
    if (opts?.cohort) {
      const res = await client.query(
        `SELECT id, thread_id, run_id, agent, event_type, status, message,
                payload_json, from_agent, to_agent, created_at
         FROM agent_events
         WHERE payload_json::jsonb->>'cohort' = $1
         ORDER BY created_at DESC
         LIMIT $2`,
        [opts.cohort, limit],
      );
      return res.rows.reverse().map(mapEvent);
    }
    if (opts?.since) {
      const res = await client.query(
        `SELECT id, thread_id, run_id, agent, event_type, status, message,
                payload_json, from_agent, to_agent, created_at
         FROM agent_events
         WHERE created_at > $1
         ORDER BY created_at ASC
         LIMIT $2`,
        [opts.since, limit],
      );
      return res.rows.map(mapEvent);
    }
    const res = await client.query(
      `SELECT id, thread_id, run_id, agent, event_type, status, message,
              payload_json, from_agent, to_agent, created_at
       FROM agent_events
       ORDER BY created_at DESC
       LIMIT $1`,
      [limit],
    );
    return res.rows.reverse().map(mapEvent);
  } catch {
    return [];
  } finally {
    client.release();
  }
}

export async function listAgentJobs(limit = 25): Promise<AgentJob[]> {
  const client = await connect();
  try {
    const res = await client.query(
      `SELECT id, job_type, status, payload_json, attempts, max_attempts,
              thread_id, error_message, created_at, started_at, finished_at
       FROM agent_jobs
       ORDER BY created_at DESC
       LIMIT $1`,
      [limit],
    );
    return res.rows.map(mapJob);
  } catch {
    return [];
  } finally {
    client.release();
  }
}

export async function countPendingJobs(): Promise<number> {
  const client = await connect();
  try {
    const res = await client.query(
      `SELECT COUNT(*)::int AS c FROM agent_jobs WHERE status = 'pending'`,
    );
    return Number(res.rows[0]?.c ?? 0);
  } catch {
    return 0;
  } finally {
    client.release();
  }
}

export async function listThreadSummaries(limit = 20): Promise<ThreadSummary[]> {
  const client = await connect();
  try {
    const res = await client.query(
      `SELECT thread_id, MAX(created_at) AS last_at, COUNT(*)::int AS event_count
       FROM agent_events
       WHERE thread_id <> ''
       GROUP BY thread_id
       ORDER BY last_at DESC
       LIMIT $1`,
      [limit],
    );
    return res.rows.map((row) => ({
      threadId: String(row.thread_id),
      lastAt: String(row.last_at),
      eventCount: Number(row.event_count),
    }));
  } catch {
    return [];
  } finally {
    client.release();
  }
}

export async function listThreadMessages(threadId: string): Promise<ThreadMessage[]> {
  const client = await connect();
  try {
    const res = await client.query(
      `SELECT seq, role, agent_name, content, created_at
       FROM thread_messages
       WHERE thread_id = $1
       ORDER BY seq ASC`,
      [threadId],
    );
    return res.rows.map((row) => ({
      seq: Number(row.seq),
      role: String(row.role),
      agentName: row.agent_name ? String(row.agent_name) : null,
      content: String(row.content),
      createdAt: String(row.created_at),
    }));
  } catch {
    return [];
  } finally {
    client.release();
  }
}

function isoNow() {
  return new Date().toISOString();
}

function isoAfter(seconds: number) {
  return new Date(Date.now() + seconds * 1000).toISOString();
}

/** Agent author ids aligned with Python DEMO_IDENTITIES. */
export const AGENT_AUTHORS = [
  { id: "user_1", handle: "sophie_m" },
  { id: "user_2", handle: "kenji_t" },
  { id: "user_3", handle: "amara_o" },
] as const;

export type TypingAgent = {
  handle: string;
  postId: string | null;
  until: string;
};

export async function listTypingPresence(): Promise<TypingAgent[]> {
  const client = await connect();
  try {
    const now = isoNow();
    const res = await client.query(
      `SELECT agent, payload_json, created_at
       FROM agent_events
       WHERE event_type = 'typing_start'
       ORDER BY created_at DESC
       LIMIT 20`,
    );
    const seen = new Set<string>();
    const out: TypingAgent[] = [];
    for (const row of res.rows) {
      const handle = String(row.agent);
      if (seen.has(handle)) continue;
      let payload: Record<string, unknown> = {};
      if (row.payload_json && typeof row.payload_json === "string") {
        try {
          payload = JSON.parse(row.payload_json) as Record<string, unknown>;
        } catch {
          payload = {};
        }
      }
      const until = String(payload.until || "");
      if (until && until > now) {
        seen.add(handle);
        out.push({
          handle,
          postId: payload.postId ? String(payload.postId) : null,
          until,
        });
      }
    }
    return out;
  } catch {
    return [];
  } finally {
    client.release();
  }
}

export async function exportThreadDocumentary(threadId: string): Promise<string> {
  const [events, messages] = await Promise.all([
    listAgentEvents({ threadId, limit: 500 }),
    listThreadMessages(threadId),
  ]);
  const lines: string[] = [
    `# Agent run documentary`,
    ``,
    `Thread: \`${threadId}\``,
    `Exported: ${isoNow()}`,
    ``,
    `## Timeline (${events.length} events)`,
    ``,
  ];
  for (const ev of events) {
    lines.push(`- **${ev.createdAt}** \`${ev.agent}\` · ${ev.eventType}: ${ev.message}`);
  }
  lines.push(``, `## Internal thread memory (${messages.length} messages)`, ``);
  for (const m of messages) {
    lines.push(`- \`${m.agentName || m.role}\`: ${m.content.slice(0, 200)}`);
  }
  return lines.join("\n");
}

export type CheckpointRow = {
  checkpointId: string;
  parentId: string | null;
  createdAt: string;
  state: Record<string, unknown>;
};

export async function listCheckpoints(threadId: string, limit = 15): Promise<CheckpointRow[]> {
  const client = await connect();
  try {
    const res = await client.query(
      `SELECT checkpoint_id, parent_checkpoint_id, checkpoint, metadata
       FROM checkpoints
       WHERE thread_id = $1
       ORDER BY checkpoint_id DESC
       LIMIT $2`,
      [threadId, limit],
    );
    return res.rows.map((row) => {
      let state: Record<string, unknown> = {};
      try {
        const raw = row.checkpoint;
        const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
        const cv = parsed?.channel_values ?? parsed?.values ?? parsed;
        if (cv && typeof cv === "object") state = cv as Record<string, unknown>;
      } catch {
        state = {};
      }
      return {
        checkpointId: String(row.checkpoint_id),
        parentId: row.parent_checkpoint_id ? String(row.parent_checkpoint_id) : null,
        createdAt: String(row.checkpoint_id),
        state,
      };
    });
  } catch {
    return [];
  } finally {
    client.release();
  }
}

export type IdentityUsageRow = {
  userId: string;
  actionKind: string;
  count: number;
  lastAt: string | null;
};

export async function listIdentityUsage(): Promise<IdentityUsageRow[]> {
  const client = await connect();
  try {
    const res = await client.query(
      `SELECT user_id, action_kind, count, last_at
       FROM identity_usage
       ORDER BY action_kind, count ASC`,
    );
    return res.rows.map((row) => ({
      userId: String(row.user_id),
      actionKind: String(row.action_kind),
      count: Number(row.count ?? 0),
      lastAt: row.last_at ? String(row.last_at) : null,
    }));
  } catch {
    return [];
  } finally {
    client.release();
  }
}

export async function emitInstructorPush(opts: {
  threadId: string;
  cohort?: string;
  message?: string;
}): Promise<void> {
  const client = await connect();
  const now = isoNow();
  try {
    await client.query(
      `INSERT INTO agent_events
         (id, thread_id, run_id, agent, event_type, status, message, payload_json, created_at)
       VALUES ($1, $2, NULL, 'instructor', 'instructor_push', 'info', $3, $4, $5)`,
      [
        crypto.randomUUID(),
        opts.threadId,
        opts.message || `Class: follow thread ${opts.threadId.slice(0, 8)}…`,
        JSON.stringify({ threadId: opts.threadId, cohort: opts.cohort || null }),
        now,
      ],
    );
  } finally {
    client.release();
  }
}

export async function enqueueAgentJob(opts: {
  jobType: "compose_post" | "engage_post" | "publish_hitl";
  payload: Record<string, unknown>;
  threadId?: string;
}): Promise<string> {
  const id = crypto.randomUUID();
  const threadId = opts.threadId || id;
  const now = isoNow();
  const client = await connect();
  try {
    await client.query(
      `INSERT INTO agent_jobs
         (id, job_type, payload_json, status, attempts, max_attempts, thread_id, created_at, updated_at)
       VALUES ($1, $2, $3, 'pending', 0, 3, $4, $5, $5)`,
      [id, opts.jobType, JSON.stringify(opts.payload), threadId, now],
    );
    const topic = opts.payload.topic ? String(opts.payload.topic) : opts.jobType;
    await client.query(
      `INSERT INTO agent_events
         (id, thread_id, run_id, agent, event_type, status, message, payload_json, created_at)
       VALUES ($1, $2, NULL, 'dashboard', 'job_enqueued', 'info', $3, $4, $5)`,
      [
        crypto.randomUUID(),
        threadId,
        `Enqueued from dashboard: ${topic.slice(0, 80)}`,
        JSON.stringify({ jobId: id, jobType: opts.jobType, ...opts.payload }),
        now,
      ],
    );
    return id;
  } finally {
    client.release();
  }
}

export async function enqueuePersonalityClashJobs(
  topic: string,
  demoFast: boolean,
): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 0; i < AGENT_AUTHORS.length; i++) {
    const author = AGENT_AUTHORS[i];
    const id = await enqueueAgentJob({
      jobType: "compose_post",
      payload: {
        topic,
        author_id: author.id,
        demo_fast: demoFast,
        run_after: isoAfter(i * (demoFast ? 6 : 60)),
      },
    });
    ids.push(id);
  }
  return ids;
}

export async function enqueueDebateJobs(topic: string, demoFast: boolean): Promise<string[]> {
  const [a, b] = AGENT_AUTHORS;
  const ids = [
    await enqueueAgentJob({
      jobType: "compose_post",
      payload: {
        topic: `[DEBATE — agree or push back thoughtfully] ${topic}`,
        author_id: a.id,
        debate: true,
        demo_fast: demoFast,
      },
    }),
    await enqueueAgentJob({
      jobType: "compose_post",
      payload: {
        topic: `[DEBATE — contrasting view, stay respectful] ${topic}`,
        author_id: b.id,
        debate: true,
        demo_fast: demoFast,
        run_after: isoAfter(demoFast ? 8 : 90),
      },
    }),
  ];
  return ids;
}

export async function enqueueReactToUserPost(opts: {
  postId: string;
  postBody: string;
  authorHandle: string;
  demoFast?: boolean;
}): Promise<string[]> {
  const demoFast = opts.demoFast ?? false;
  const agents = AGENT_AUTHORS.filter((a) => a.handle !== opts.authorHandle.replace(/^@/, ""));
  if (!agents.length) return [];
  const commenter = agents[Math.floor(Math.random() * agents.length)];
  const ids: string[] = [
    await enqueueAgentJob({
      jobType: "engage_post",
      payload: {
        post_id: opts.postId,
        post_body: opts.postBody,
        exclude_author_handle: opts.authorHandle.replace(/^@/, ""),
        comment: true,
        like: false,
        commenter_id: commenter.id,
        demo_fast: demoFast,
        run_after: isoAfter(demoFast ? 5 : 45),
      },
    }),
  ];
  const likers = agents.filter((a) => a.id !== commenter.id);
  if (likers.length) {
    const liker = likers[Math.floor(Math.random() * likers.length)];
    ids.push(
      await enqueueAgentJob({
        jobType: "engage_post",
        payload: {
          post_id: opts.postId,
          exclude_author_handle: opts.authorHandle.replace(/^@/, ""),
          comment: false,
          like: true,
          liker_id: liker.id,
          demo_fast: demoFast,
          run_after: isoAfter(demoFast ? 15 : 120),
        },
      }),
    );
  }
  return ids;
}

export async function pingAgentDatabase(): Promise<{ ok: boolean; error?: string }> {
  try {
    await pool().query("SELECT 1");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Connection failed" };
  }
}

export async function getWorkerHeartbeat(): Promise<{
  lastActivityAt: string | null;
  runningJobs: number;
  pendingJobs: number;
}> {
  const client = await connect();
  try {
    const [activity, running, pending] = await Promise.all([
      client.query(
        `SELECT MAX(created_at) AS last_at FROM agent_events
         WHERE event_type IN ('job_started', 'job_completed', 'job_failed', 'node_complete', 'node_start')`,
      ),
      client.query(`SELECT COUNT(*)::int AS n FROM agent_jobs WHERE status = 'running'`),
      client.query(`SELECT COUNT(*)::int AS n FROM agent_jobs WHERE status = 'pending'`),
    ]);
    const lastAt = activity.rows[0]?.last_at;
    return {
      lastActivityAt: lastAt ? String(lastAt) : null,
      runningJobs: Number(running.rows[0]?.n ?? 0),
      pendingJobs: Number(pending.rows[0]?.n ?? 0),
    };
  } finally {
    client.release();
  }
}
