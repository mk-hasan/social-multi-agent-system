/** Extra explorer content: checklist, architecture, economics, break demos. */

export type BreakScenario = {
  id: string;
  label: string;
  description: string;
  action: string;
  payload?: Record<string, unknown>;
};

export const BREAK_SCENARIOS: BreakScenario[] = [
  {
    id: "validator_retry",
    label: "Validator retry",
    description: "Forces a too-short draft → critic loop back to composer",
    action: "break_validator",
    payload: { inject_failure: "force_bad_draft", topic: "Explore: validator retry loop" },
  },
  {
    id: "llm_timeout",
    label: "LLM timeout",
    description: "Simulates LLM failure — job fails with compose_failed",
    action: "break_llm_timeout",
    payload: { inject_failure: "llm_timeout", topic: "Explore: LLM timeout" },
  },
  {
    id: "api_401",
    label: "API 401",
    description: "Simulates feed API auth failure at publish step",
    action: "break_api_401",
    payload: { inject_failure: "api_401", topic: "Explore: tool use failure", demo_fast: true },
  },
  {
    id: "quiet_hours",
    label: "Quiet hours",
    description: "Compose skipped when FEED_QUIET_HOURS matches (no demo_fast)",
    action: "break_quiet_hours",
    payload: { topic: "Explore: quiet hours skip", demo_fast: false },
  },
  {
    id: "empty_engage",
    label: "Empty feed engage",
    description: "Engage job with no matching posts — observe graceful skip",
    action: "break_empty_engage",
  },
  {
    id: "hitl",
    label: "Human-in-the-loop",
    description: "Pauses after validation — you approve before publish",
    action: "hitl_compose",
    payload: { hitl: true, topic: "Explore: HITL approval gate", demo_fast: true },
  },
];

export const FAILURE_INJECTIONS = [
  { id: "force_bad_draft", label: "Bad draft → validator retry" },
  { id: "llm_timeout", label: "LLM timeout" },
  { id: "api_401", label: "Feed API 401" },
  { id: "validator_fail", label: "Force validator fail loop" },
];

export const ARCHITECTURE_LAYERS: {
  id: string;
  label: string;
  paths: string[];
  nodes: string[];
}[] = [
  {
    id: "graph",
    label: "LangGraph",
    paths: ["src/social_multi_agent/graph/builder.py", "src/social_multi_agent/graph/routing.py"],
    nodes: ["coordinator", "topic_source", "post_composer", "validator", "create_post", "commenter", "liker", "hitl_gate"],
  },
  {
    id: "services",
    label: "Services",
    paths: ["src/social_multi_agent/services/"],
    nodes: ["coordinator", "topic_source", "post_composer", "validator", "create_post", "commenter", "liker", "hitl_gate"],
  },
  {
    id: "adapters",
    label: "Adapters (ports impl)",
    paths: [
      "src/social_multi_agent/adapters/chat_llm.py",
      "src/social_multi_agent/adapters/feed_http.py",
      "src/social_multi_agent/adapters/pg_database.py",
    ],
    nodes: ["post_composer", "validator", "create_post", "commenter", "liker"],
  },
  {
    id: "worker",
    label: "Worker / queue",
    paths: ["src/social_multi_agent/worker/runner.py", "src/social_multi_agent/worker/jobs.py"],
    nodes: [],
  },
  {
    id: "feed",
    label: "feed-web (tools)",
    paths: ["feed-web/src/app/api/v1/posts/route.ts"],
    nodes: ["create_post", "commenter", "liker"],
  },
];

export const GRAPH_MERMAID = `flowchart LR
  coord[Coordinator] --> topic[Topic]
  topic --> compose[Composer]
  compose --> val[Validator]
  val -->|pass + HITL| hitl[HITL gate]
  val -->|pass| pub[Publisher]
  val -->|fail + retries| compose
  val -->|max retries| discard[Discard]
  hitl --> END1((END))
  pub --> comment[Commenter]
  comment --> like[Liker]
  like --> END2((END))
  discard --> END3((END))`;

/** How agents coordinate — three layers (Communication tab). */
export const COMMUNICATION_MERMAID = `flowchart TB
  subgraph inGraph [In-graph — shared state]
    S[(GraphState blackboard)]
    C[Coordinator] --> S
    P[Composer] --> S
    V[Validator] --> S
  end
  subgraph tools [Tool protocol — shared environment]
    API[feed-web REST API]
    F[(Public feed)]
    API --> F
  end
  subgraph async [Async coordination]
    Q[(Job queue)]
    W[Worker]
    W --> Q
  end
  subgraph observe [Observability]
    E[(agent_events)]
    SSE[SSE stream]
    E --> SSE
  end
  S --> P
  V -->|pass| API
  Q -->|engage jobs| API
  inGraph --> E
  tools --> E`;

export const EXPLORATION_CHECKLIST: { id: string; label: string; eventMatch: string }[] = [
  { id: "saw_pipeline", label: "I watched a node light up in the pipeline", eventMatch: "node_complete" },
  { id: "saw_retry", label: "I saw a validator retry (↩ edge)", eventMatch: "validation_rejected" },
  { id: "saw_post", label: "I saw a post appear on the feed", eventMatch: "post_created" },
  { id: "saw_cross", label: "I saw cross-agent engagement scheduled", eventMatch: "cross_engagement_scheduled" },
  { id: "saw_state", label: "I read a GraphState diff on a node", eventMatch: "node_complete" },
  { id: "saw_assignment", label: "I saw why an agent was picked", eventMatch: "assignment_reason" },
  { id: "saw_hitl", label: "I saw human-in-the-loop approval", eventMatch: "hitl_pending" },
];

/** @deprecated Use EXPLORATION_CHECKLIST */
export const STUDENT_CHECKLIST = EXPLORATION_CHECKLIST;

/** Rough $ estimate: GPT-4o-mini class ~ $0.15 / 1M input + $0.60 / 1M output (teaching estimate). */
export function estimateCostUsd(tokens: number): number {
  return (tokens / 1_000_000) * 0.4;
}

export const CHECKLIST_STORAGE_KEY = "agent-lab-checklist-v1";

export function loadChecklist(): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(CHECKLIST_STORAGE_KEY) || "{}") as Record<string, boolean>;
  } catch {
    return {};
  }
}

export function saveChecklist(state: Record<string, boolean>) {
  if (typeof window === "undefined") return;
  localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(state));
}
