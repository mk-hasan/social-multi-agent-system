import type { CurriculumTabId } from "@/lib/agent-knowledge";

export const START_HERE_DISMISSED_KEY = "agent-explorer-start-dismissed-v1";
export const EXPLORE_STEP_KEY = "agent-explorer-step-v1";

export type WorkerStatus = "active" | "queued" | "missing" | "idle" | "sample";

export type ExploreActionKey =
  | "watch_sample"
  | "watch_sample_retry"
  | "tab_agents"
  | "scroll_pipeline"
  | "enqueue_demo"
  | "break_validator"
  | "enqueue_compose"
  | "personality_clash"
  | "sample_cinema"
  | "tab_langchain";

export function loadStartHereDismissed(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(START_HERE_DISMISSED_KEY) === "1";
}

export function saveStartHereDismissed(): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(START_HERE_DISMISSED_KEY, "1");
}

export function loadExploreStep(): number {
  if (typeof window === "undefined") return 0;
  try {
    const n = parseInt(localStorage.getItem(EXPLORE_STEP_KEY) || "0", 10);
    if (!Number.isFinite(n)) return 0;
    return Math.min(Math.max(n, 0), 7);
  } catch {
    return 0;
  }
}

export function saveExploreStep(step: number): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(EXPLORE_STEP_KEY, String(step));
}

export const EXPLORE_ACTION_LABELS: Record<ExploreActionKey, string> = {
  watch_sample: "Watch sample run",
  watch_sample_retry: "Watch validator retry sample",
  tab_agents: "Open Agents 101 tab",
  scroll_pipeline: "Go to pipeline",
  enqueue_demo: "Run Morning routine demo",
  break_validator: "Trigger validator retry",
  enqueue_compose: "Enqueue full compose run",
  personality_clash: "Run Personality clash",
  sample_cinema: "Replay sample in cinema mode",
  tab_langchain: "Open LangChain tab",
};

export const WORKER_CMD = ".venv/bin/python main.py --worker";

export type SetupStep = {
  id: string;
  title: string;
  description: string;
  command: string;
  /** Which prerequisite key this step satisfies, if any */
  check?: "feedApp" | "agentDb" | "agentApiKeys" | "worker";
};

export const SETUP_STEPS: SetupStep[] = [
  {
    id: "feed",
    title: "Start the feed app",
    description: "Runs the social feed UI and API on port 3001.",
    command: "cd feed-web && npm run dev",
    check: "feedApp",
  },
  {
    id: "database",
    title: "Create databases and seed demo users",
    description: "Postgres for feed + agent DB; seed prints API keys to copy.",
    command: "cd feed-web && docker compose up -d && npx prisma db push && npm run db:seed",
    check: "agentDb",
  },
  {
    id: "keys",
    title: "Copy API keys to agent .env",
    description: "Paste FEED_API_KEY_USER_1…_3 from seed output into the repo root .env.",
    command: "# In repo root .env:\nFEED_API_KEY_USER_1=...\nFEED_API_KEY_USER_2=...\nFEED_API_KEY_USER_3=...",
    check: "agentApiKeys",
  },
  {
    id: "agent",
    title: "Install the Python agent",
    description: "Editable install + LLM key (DeepSeek or other provider).",
    command: "python3 -m venv .venv && source .venv/bin/activate && pip install -e .",
  },
  {
    id: "worker",
    title: "Start the worker (for live demos)",
    description: "Processes compose, engage, and break-it jobs from the explorer.",
    command: WORKER_CMD,
    check: "worker",
  },
];

/** Step index (0-based) whose actionKey should advance when this sample thread loads. */
export function sampleAdvanceTargetStep(threadId: string): number | null {
  if (threadId === "sample") return 0;
  if (threadId === "sample-retry") return 3;
  return null;
}

/** Step indices that advance immediately when the action button is clicked. */
export const IMMEDIATE_ADVANCE_ACTIONS: ExploreActionKey[] = [
  "scroll_pipeline",
  "tab_agents",
  "tab_langchain",
];

/** Step index whose action advances when a live job completes successfully. */
export function jobCompleteAdvanceStep(actionKey: ExploreActionKey): number | null {
  switch (actionKey) {
    case "enqueue_demo":
      return 2;
    case "enqueue_compose":
      return 4;
    case "personality_clash":
      return 5;
    default:
      return null;
  }
}

/** Infer whether the background worker is processing jobs. */
export function inferWorkerStatus(opts: {
  isSampleReplay: boolean;
  pendingJobs: number;
  jobs: { status: string; createdAt: string }[];
  liveEvents: { eventType: string; createdAt: string }[];
}): WorkerStatus {
  if (opts.isSampleReplay) return "sample";

  const now = Date.now();
  const running = opts.jobs.some((j) => j.status === "running");
  if (running) return "active";

  const recentActivity = opts.liveEvents.some((e) => {
    const age = now - new Date(e.createdAt).getTime();
    return (
      age < 10 * 60 * 1000 &&
      ["node_complete", "node_start", "job_started", "job_completed", "job_failed"].includes(e.eventType)
    );
  });
  if (recentActivity) return "active";

  const stalePending =
    opts.pendingJobs > 0 &&
    opts.jobs.some(
      (j) => j.status === "pending" && now - new Date(j.createdAt).getTime() > 20_000,
    );
  if (stalePending) return "missing";

  if (opts.pendingJobs > 0) return "queued";

  return "idle";
}

export type ExplorePathStep = {
  step: number;
  title: string;
  body: string;
  focus: CurriculumTabId;
  tryIt?: string;
  actionKey?: ExploreActionKey;
};

export const EXPLORE_PATH: ExplorePathStep[] = [
  {
    step: 1,
    title: "Chatbot vs agent",
    body: "Contrast one-shot chat with this multi-step pipeline that publishes to a real feed.",
    focus: "agents",
    tryIt: "Watch the sample run first — no worker needed. Then try your own demo.",
    actionKey: "watch_sample",
  },
  {
    step: 2,
    title: "Walk the graph",
    body: "Click each pipeline node. Read the pattern badge, LangGraph concept, and source file paths.",
    focus: "langgraph",
    actionKey: "scroll_pipeline",
  },
  {
    step: 3,
    title: "Run live",
    body: "Start the worker and enqueue a topic. Nodes pulse; the event stream fills in real time.",
    focus: "langgraph",
    tryIt: "Terminal: .venv/bin/python main.py --worker — then enqueue.",
    actionKey: "enqueue_demo",
  },
  {
    step: 4,
    title: "Critic loop",
    body: "Trigger a validator retry — watch draft → feedback → ↩ retry edge (Generator–Critic).",
    focus: "patterns",
    tryIt: "Watch the bundled retry sample, or run Break it live with the worker.",
    actionKey: "watch_sample_retry",
  },
  {
    step: 5,
    title: "Multi-agent handoff",
    body: "One agent posts; another comments; a third likes — coordinated via shared state and the feed API.",
    focus: "communication",
    actionKey: "enqueue_compose",
  },
  {
    step: 6,
    title: "Three voices",
    body: "Personality clash or Debate — compare how personas shape output on the same topic.",
    focus: "agents",
    actionKey: "personality_clash",
  },
  {
    step: 7,
    title: "Replay & export",
    body: "Scrub a thread replay, enable cinema mode, export an explore pack for offline reading.",
    focus: "langgraph",
    actionKey: "sample_cinema",
  },
  {
    step: 8,
    title: "LangChain layer",
    body: "Prompt inspector + chat_llm.py — see LLM calls inside graph nodes.",
    focus: "langchain",
    actionKey: "tab_langchain",
  },
];
