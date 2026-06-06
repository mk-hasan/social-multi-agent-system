import type { AgentEvent, ThreadMessage } from "@/lib/agent-db";

/** Built-in replay threads — work without worker or database. */
export const SAMPLE_THREAD_ID = "sample";
export const SAMPLE_RETRY_THREAD_ID = "sample-retry";

export const SAMPLE_THREADS = [
  { id: SAMPLE_THREAD_ID, label: "Sample run (happy path)" },
  { id: SAMPLE_RETRY_THREAD_ID, label: "Sample run (validator retry)" },
] as const;

const BASE = new Date("2026-01-15T10:00:00.000Z").getTime();
const RETRY_BASE = new Date("2026-01-15T11:00:00.000Z").getTime();

function ts(base: number, seconds: number): string {
  return new Date(base + seconds * 1000).toISOString();
}

function ev(
  threadId: string,
  runId: string,
  id: string,
  base: number,
  sec: number,
  agent: string,
  eventType: string,
  status: string,
  message: string,
  extra?: Partial<Pick<AgentEvent, "payload" | "fromAgent" | "toAgent">>,
): AgentEvent {
  return {
    id: `${threadId}-${id}`,
    threadId,
    runId,
    agent,
    eventType,
    status,
    message,
    payload: extra?.payload ?? null,
    fromAgent: extra?.fromAgent ?? null,
    toAgent: extra?.toAgent ?? null,
    createdAt: ts(base, sec),
  };
}

const SAMPLE_EVENTS: AgentEvent[] = [
  ev(SAMPLE_THREAD_ID, "sample-run-1", "1", BASE, 0, "worker", "job_enqueued", "info", "Compose job queued", {
    payload: { topic: "What's one small habit that improved your daily routine?" },
  }),
  ev(SAMPLE_THREAD_ID, "sample-run-1", "2", BASE, 2, "worker", "job_started", "active", "Worker claimed compose_post job"),
  ev(SAMPLE_THREAD_ID, "sample-run-1", "3", BASE, 3, "coordinator", "node_start", "active", "Coordinator started"),
  ev(SAMPLE_THREAD_ID, "sample-run-1", "4", BASE, 4, "coordinator", "assignment_reason", "success", "Picked Sophie as author (weighted rotation)", {
    payload: { role: "author", handle: "sophie_m" },
  }),
  ev(SAMPLE_THREAD_ID, "sample-run-1", "5", BASE, 6, "coordinator", "node_complete", "success", "Roles assigned: Sophie posts, Kenji comments, Amara likes"),
  ev(SAMPLE_THREAD_ID, "sample-run-1", "6", BASE, 8, "topic_source", "node_complete", "success", "Topic resolved"),
  ev(SAMPLE_THREAD_ID, "sample-run-1", "7", BASE, 12, "post_composer", "node_start", "active", "Composer started"),
  ev(SAMPLE_THREAD_ID, "sample-run-1", "8", BASE, 18, "post_composer", "node_complete", "success", "Draft composed in Sophie's voice", {
    payload: {
      llmSnapshot: {
        node: "post_composer",
        promptPreview: "You are Sophie Müller… Write a short feed post about: morning routine habit",
        metrics: { estimatedTokens: 420, latencyMs: 1840 },
      },
    },
  }),
  ev(SAMPLE_THREAD_ID, "sample-run-1", "9", BASE, 20, "validator", "node_start", "active", "Validator started"),
  ev(SAMPLE_THREAD_ID, "sample-run-1", "10", BASE, 24, "validator", "node_complete", "success", "Quality passed (rules + LLM critic)", {
    payload: {
      llmSnapshot: {
        node: "validator",
        promptPreview: "Evaluate this post for quality…",
        metrics: { estimatedTokens: 180, latencyMs: 920 },
      },
    },
  }),
  ev(SAMPLE_THREAD_ID, "sample-run-1", "11", BASE, 28, "create_post", "post_created", "success", "Post published to feed as @sophie_m", {
    payload: { postId: "sample-post-1", bodyPreview: "I started laying out clothes the night before…" },
  }),
  ev(SAMPLE_THREAD_ID, "sample-run-1", "12", BASE, 29, "create_post", "node_complete", "success", "post_id set in GraphState"),
  ev(SAMPLE_THREAD_ID, "sample-run-1", "13", BASE, 35, "commenter", "comment_created", "success", "Kenji commented on Sophie's post", {
    fromAgent: "kenji_t",
    toAgent: "sophie_m",
  }),
  ev(SAMPLE_THREAD_ID, "sample-run-1", "14", BASE, 36, "commenter", "node_complete", "success", "Comment posted via feed API"),
  ev(SAMPLE_THREAD_ID, "sample-run-1", "15", BASE, 40, "liker", "like_created", "success", "Amara liked the post", {
    fromAgent: "amara_o",
    toAgent: "sophie_m",
  }),
  ev(SAMPLE_THREAD_ID, "sample-run-1", "16", BASE, 41, "liker", "node_complete", "success", "Like toggled via feed API"),
  ev(SAMPLE_THREAD_ID, "sample-run-1", "17", BASE, 42, "worker", "job_completed", "success", "Compose pipeline finished"),
  ev(SAMPLE_THREAD_ID, "sample-run-1", "18", BASE, 45, "worker", "cross_engagement_scheduled", "info", "Delayed engage jobs queued", {
    payload: { delaySec: 25 },
  }),
];

const SAMPLE_RETRY_EVENTS: AgentEvent[] = [
  ev(SAMPLE_RETRY_THREAD_ID, "sample-retry-1", "1", RETRY_BASE, 0, "worker", "job_enqueued", "info", "Compose job with forced bad draft injection", {
    payload: { topic: "Explore: validator retry loop", inject_failure: "force_bad_draft" },
  }),
  ev(SAMPLE_RETRY_THREAD_ID, "sample-retry-1", "2", RETRY_BASE, 2, "worker", "job_started", "active", "Worker claimed compose_post job"),
  ev(SAMPLE_RETRY_THREAD_ID, "sample-retry-1", "3", RETRY_BASE, 4, "coordinator", "node_complete", "success", "Roles assigned"),
  ev(SAMPLE_RETRY_THREAD_ID, "sample-retry-1", "4", RETRY_BASE, 6, "topic_source", "node_complete", "success", "Topic resolved"),
  ev(SAMPLE_RETRY_THREAD_ID, "sample-retry-1", "5", RETRY_BASE, 10, "post_composer", "node_start", "active", "Composer attempt 1"),
  ev(SAMPLE_RETRY_THREAD_ID, "sample-retry-1", "6", RETRY_BASE, 14, "post_composer", "node_complete", "success", "Draft too short (injected bad draft)", {
    payload: { post_body: "Too short." },
  }),
  ev(SAMPLE_RETRY_THREAD_ID, "sample-retry-1", "7", RETRY_BASE, 16, "validator", "node_start", "active", "Validator started"),
  ev(SAMPLE_RETRY_THREAD_ID, "sample-retry-1", "8", RETRY_BASE, 18, "validator", "validation_rejected", "warning", "Rejected: body too short, needs more detail", {
    payload: {
      draftBefore: "Too short.",
      feedback: "Expand with a concrete habit and why it helped. Minimum length not met.",
      retry_count: 1,
    },
  }),
  ev(SAMPLE_RETRY_THREAD_ID, "sample-retry-1", "9", RETRY_BASE, 19, "validator", "node_complete", "warning", "quality_passed=false → route back to composer"),
  ev(SAMPLE_RETRY_THREAD_ID, "sample-retry-1", "10", RETRY_BASE, 22, "post_composer", "node_start", "active", "Composer retry with validator_feedback"),
  ev(SAMPLE_RETRY_THREAD_ID, "sample-retry-1", "11", RETRY_BASE, 28, "post_composer", "node_complete", "success", "Revised draft with feedback incorporated", {
    payload: {
      llmSnapshot: {
        node: "post_composer",
        promptPreview: "Retry — incorporate validator feedback: expand with concrete habit…",
        metrics: { estimatedTokens: 380, latencyMs: 1620 },
      },
    },
  }),
  ev(SAMPLE_RETRY_THREAD_ID, "sample-retry-1", "12", RETRY_BASE, 30, "validator", "node_start", "active", "Validator re-check"),
  ev(SAMPLE_RETRY_THREAD_ID, "sample-retry-1", "13", RETRY_BASE, 34, "validator", "node_complete", "success", "Quality passed on second attempt"),
  ev(SAMPLE_RETRY_THREAD_ID, "sample-retry-1", "14", RETRY_BASE, 38, "create_post", "post_created", "success", "Post published after retry loop"),
  ev(SAMPLE_RETRY_THREAD_ID, "sample-retry-1", "15", RETRY_BASE, 42, "commenter", "node_complete", "success", "Comment posted"),
  ev(SAMPLE_RETRY_THREAD_ID, "sample-retry-1", "16", RETRY_BASE, 46, "liker", "node_complete", "success", "Like recorded"),
  ev(SAMPLE_RETRY_THREAD_ID, "sample-retry-1", "17", RETRY_BASE, 48, "worker", "job_completed", "success", "Pipeline finished after Generator–Critic loop"),
];

const SAMPLE_MESSAGES: ThreadMessage[] = [
  {
    seq: 1,
    role: "assistant",
    agentName: "coordinator",
    content: "Assigned sophie_m as author, kenji_t as commenter, amara_o as liker.",
    createdAt: ts(BASE, 6),
  },
  {
    seq: 2,
    role: "assistant",
    agentName: "post_composer",
    content: "Draft: I started laying out clothes the night before. Mornings feel calmer.",
    createdAt: ts(BASE, 18),
  },
  {
    seq: 3,
    role: "assistant",
    agentName: "validator",
    content: "Verdict: pass — clear English, on-topic, appropriate length.",
    createdAt: ts(BASE, 24),
  },
];

const SAMPLE_RETRY_MESSAGES: ThreadMessage[] = [
  {
    seq: 1,
    role: "assistant",
    agentName: "post_composer",
    content: "Attempt 1 draft: Too short.",
    createdAt: ts(RETRY_BASE, 14),
  },
  {
    seq: 2,
    role: "assistant",
    agentName: "validator",
    content: "Rejected — expand with a concrete habit. Routing back to composer.",
    createdAt: ts(RETRY_BASE, 18),
  },
  {
    seq: 3,
    role: "assistant",
    agentName: "post_composer",
    content: "Attempt 2: I block ten minutes each evening to prep breakfast and tomorrow's top task — small habit, big clarity.",
    createdAt: ts(RETRY_BASE, 28),
  },
];

const SAMPLE_DATA: Record<string, { events: AgentEvent[]; messages: ThreadMessage[] }> = {
  [SAMPLE_THREAD_ID]: { events: SAMPLE_EVENTS, messages: SAMPLE_MESSAGES },
  [SAMPLE_RETRY_THREAD_ID]: { events: SAMPLE_RETRY_EVENTS, messages: SAMPLE_RETRY_MESSAGES },
};

export function getSampleThreadData(threadId: string = SAMPLE_THREAD_ID): {
  events: AgentEvent[];
  messages: ThreadMessage[];
} {
  return SAMPLE_DATA[threadId] ?? SAMPLE_DATA[SAMPLE_THREAD_ID];
}

export function isSampleThread(threadId: string | null | undefined): boolean {
  return threadId === SAMPLE_THREAD_ID || threadId === SAMPLE_RETRY_THREAD_ID;
}

export function resolveSampleThreadId(threadId: string | null | undefined): string | null {
  if (threadId === SAMPLE_THREAD_ID || threadId === SAMPLE_RETRY_THREAD_ID) return threadId;
  return null;
}
