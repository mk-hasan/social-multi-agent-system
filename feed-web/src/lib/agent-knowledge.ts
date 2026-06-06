/** Educational copy for the interactive live dashboard. */

export type PipelineNodeId =
  | "coordinator"
  | "topic_source"
  | "post_composer"
  | "validator"
  | "create_post"
  | "commenter"
  | "liker";

export const PIPELINE_NODES: {
  id: PipelineNodeId;
  label: string;
  role: string;
  inputs: string;
  outputs: string;
  pattern?: string;
  langgraphConcept?: string;
}[] = [
  {
    id: "coordinator",
    label: "Coordinator",
    role: "Picks which demo user posts, comments, and likes — weighted by past usage so roles rotate fairly.",
    inputs: "thread_id, optional prior assignments",
    outputs: "assigned_author_id, assigned_commenter_id, assigned_liker_id",
    pattern: "Orchestrator",
    langgraphConcept: "Entry node · state assignment",
  },
  {
    id: "topic_source",
    label: "Topic",
    role: "Resolves what the post is about: CLI flag, env var, user message, trend-aware feed scan, or room-specific topics.",
    inputs: "topic (optional), FEED_TOPIC, message history, feed trends",
    outputs: "topic string",
    pattern: "Context builder",
    langgraphConcept: "Deterministic node · enriches state",
  },
  {
    id: "post_composer",
    label: "Composer",
    role: "LLM writes the post in English using the author's persona (bio, tone, interests). Retries include validator feedback.",
    inputs: "topic, persona, validator_feedback (on retry)",
    outputs: "post_body draft",
    pattern: "Generator (LLM)",
    langgraphConcept: "LLM node · may loop from validator",
  },
  {
    id: "validator",
    label: "Validator",
    role: "Rules gate (length, English-only) plus LLM critic. Failed posts loop back to Composer (max retries).",
    inputs: "post_body, topic",
    outputs: "quality_passed, validator_feedback",
    pattern: "Generator–Critic",
    langgraphConcept: "Conditional edge · routes retry or publish",
  },
  {
    id: "create_post",
    label: "Publisher",
    role: "POSTs the approved body to feed-web as the assigned author (Bearer API key).",
    inputs: "post_body, author API key",
    outputs: "post_id on the feed",
    pattern: "Tool use",
    langgraphConcept: "Side-effect node · external API",
  },
  {
    id: "commenter",
    label: "Commenter",
    role: "A different user writes a short English comment via LLM + posts it to the feed API.",
    inputs: "post_id, post_body, commenter persona",
    outputs: "comment on feed",
    pattern: "Multi-agent tool use",
    langgraphConcept: "Sequential node · different identity",
  },
  {
    id: "liker",
    label: "Liker",
    role: "Third user toggles a like on the post — simulates social engagement.",
    inputs: "post_id, liker API key",
    outputs: "like count update",
    pattern: "Tool use",
    langgraphConcept: "Terminal action before END",
  },
];

/** Design pattern badge per node (agentic design patterns). */
export const NODE_PATTERNS: Record<
  PipelineNodeId,
  { pattern: string; teach: string }
> = {
  coordinator: {
    pattern: "Orchestrator",
    teach: "Central coordinator assigns roles to specialized agents — classic multi-agent orchestration.",
  },
  topic_source: {
    pattern: "Context builder",
    teach: "Gathers and normalizes inputs (env, user, trends) before the LLM acts.",
  },
  post_composer: {
    pattern: "Generator",
    teach: "LLM produces a draft artifact (the post). Persona steers voice without hard-coded templates.",
  },
  validator: {
    pattern: "Generator–Critic",
    teach: "A critic evaluates the generator's output. Failed quality triggers a conditional edge back to compose.",
  },
  create_post: {
    pattern: "Tool use",
    teach: "The agent acts on the world via an HTTP tool (feed API) — not just text in a chat window.",
  },
  commenter: {
    pattern: "Multi-agent handoff",
    teach: "A different identity takes over the next step — simulates real social cross-user behavior.",
  },
  liker: {
    pattern: "Tool use",
    teach: "Simple tool invocation (like toggle) closes the engagement loop.",
  },
};

/** Source files to open while teaching each node. */
export const NODE_SOURCES: Record<
  PipelineNodeId,
  { service: string; graph: string; langchain?: string; state?: string }
> = {
  coordinator: {
    service: "src/social_multi_agent/services/coordinator.py",
    graph: "src/social_multi_agent/graph/builder.py",
    state: "src/social_multi_agent/domain/state.py",
  },
  topic_source: {
    service: "src/social_multi_agent/services/topic_source.py",
    graph: "src/social_multi_agent/graph/builder.py",
  },
  post_composer: {
    service: "src/social_multi_agent/services/post_composer.py",
    graph: "src/social_multi_agent/graph/nodes.py",
    langchain: "src/social_multi_agent/adapters/chat_llm.py",
  },
  validator: {
    service: "src/social_multi_agent/services/validator.py",
    graph: "src/social_multi_agent/graph/routing.py",
    langchain: "src/social_multi_agent/adapters/chat_llm.py",
  },
  create_post: {
    service: "src/social_multi_agent/services/post_persistence.py",
    graph: "src/social_multi_agent/graph/builder.py",
  },
  commenter: {
    service: "src/social_multi_agent/services/engagement.py",
    graph: "src/social_multi_agent/graph/builder.py",
    langchain: "src/social_multi_agent/adapters/chat_llm.py",
  },
  liker: {
    service: "src/social_multi_agent/services/engagement.py",
    graph: "src/social_multi_agent/graph/builder.py",
  },
};

export type CurriculumTabId =
  | "agents"
  | "langgraph"
  | "patterns"
  | "langchain"
  | "communication"
  | "production";

export const CURRICULUM_TABS: {
  id: CurriculumTabId;
  label: string;
  subtitle: string;
  sections: { title: string; body: string; highlight?: string; systemDoc?: string }[];
}[] = [
  {
    id: "agents",
    label: "Agents 101",
    subtitle: "What makes this an agent, not a chatbot?",
    sections: [
      {
        title: "Goal-driven loop",
        body: "This system pursues a goal (publish a quality post + engage) through multiple steps, not one prompt/response.",
        highlight: "Watch the pipeline light up: each step is autonomous once the worker starts.",
        systemDoc: "workflow-pipeline",
      },
      {
        title: "Tools & side effects",
        body: "Nodes call the real feed API — posts, comments, and likes appear on the public feed. That's agency: changing the environment.",
        highlight: "Open the Feed pane → see output land in production-like UI.",
        systemDoc: "engagement-comments-and-likes",
      },
      {
        title: "Memory",
        body: "Short-term: GraphState + thread messages. Long-term: topic history and identity usage in Postgres.",
        highlight: "Replay a thread → read Agent conversation (internal memory).",
        systemDoc: "memory-model",
      },
      {
        title: "Multi-agent",
        body: "Three personas with different voices. Coordinator assigns who posts, comments, and likes.",
        highlight: "Try Personality clash — same topic, three voices.",
        systemDoc: "architecture",
      },
      {
        title: "Chatbot vs agent (quick test)",
        body: "A chatbot answers once. This workflow plans, drafts, self-corrects, publishes, and triggers delayed cross-agent engagement.",
        systemDoc: "overview",
      },
    ],
  },
  {
    id: "langgraph",
    label: "LangGraph",
    subtitle: "State graphs, nodes, edges, checkpoints",
    sections: [
      {
        title: "StateGraph",
        body: "LangGraph models workflows as a graph. Shared state (GraphState) flows through nodes; each node returns partial updates.",
        highlight: "Click a pipeline node → State diff panel shows keys changing.",
        systemDoc: "graph-state",
      },
      {
        title: "Nodes",
        body: "Each box in the pipeline is a LangGraph node wrapping a Python service (coordinator, composer, validator, …).",
        highlight: "Source links point to services/*.py and graph/builder.py.",
        systemDoc: "architecture",
      },
      {
        title: "Conditional edges",
        body: "After Validator: pass → publish, fail + retries left → Composer, else → Discard. That's route_after_validator in routing.py.",
        highlight: "Look for the ↩ retry arrow between Validator and Composer.",
        systemDoc: "post-composition-and-validation",
      },
      {
        title: "thread_id & checkpoints",
        body: "Each run has a thread_id. LangGraph checkpoints full state per thread — enables replay and debugging.",
        highlight: "Replay dropdown + cinema mode = time-travel teaching.",
        systemDoc: "graph-state",
      },
      {
        title: "LangGraph Studio",
        body: "Run langgraph dev locally for the static graph diagram. Use this dashboard for live runtime + social output.",
        systemDoc: "langgraph-studio",
      },
    ],
  },
  {
    id: "patterns",
    label: "Design patterns",
    subtitle: "Agentic patterns visible in this codebase",
    sections: [
      {
        title: "Orchestrator",
        body: "Coordinator picks author, commenter, liker — role assignment before specialized work.",
        highlight: "Pattern badge on Coordinator node.",
        systemDoc: "workflow-pipeline",
      },
      {
        title: "Generator–Critic",
        body: "Composer generates; Validator critiques. Loop until quality_passed or max retries.",
        highlight: "Validator rejection panel shows draft → feedback → retry.",
        systemDoc: "post-composition-and-validation",
      },
      {
        title: "Tool use",
        body: "Publisher, Commenter, Liker call feed-web REST APIs with per-user Bearer keys.",
        systemDoc: "engagement-comments-and-likes",
      },
      {
        title: "Routing / reflection",
        body: "Conditional routing implements reflection without a separate 'reflect' node — feedback goes back as validator_feedback in state.",
        systemDoc: "graph-state",
      },
      {
        title: "Worker queue",
        body: "Compose and engage run as background jobs with human-like delays — production agentic engineering, not sync-only demos.",
        highlight: "Job queue panel + cross_engagement_scheduled events.",
        systemDoc: "job-queue-and-worker",
      },
      {
        title: "Observability",
        body: "Structured agent_events, SSE stream, LLM latency/token estimates — how you operate agents in the wild.",
        systemDoc: "observability",
      },
    ],
  },
  {
    id: "langchain",
    label: "LangChain layer",
    subtitle: "Where LangChain fits under LangGraph",
    sections: [
      {
        title: "LLM adapter",
        body: "ChatLlmAdapter wraps the chat model for complete_text and complete_structured calls used by Composer, Validator, and Engagement.",
        highlight: "src/social_multi_agent/adapters/chat_llm.py",
        systemDoc: "post-composition-and-validation",
      },
      {
        title: "Structured output",
        body: "Validator uses complete_structured with a Pydantic schema (ValidationVerdict) — LangChain-style typed LLM outputs.",
        systemDoc: "post-composition-and-validation",
      },
      {
        title: "LangGraph vs LangChain",
        body: "LangChain = model + prompts + tools primitives. LangGraph = orchestration, state, checkpoints, conditional flow on top.",
        highlight: "This app: LangGraph owns the loop; LangChain powers individual LLM calls inside nodes.",
        systemDoc: "architecture",
      },
      {
        title: "Tracing",
        body: "llm_trace records latency and token estimates per call — surfaced in the dashboard header during live runs.",
        systemDoc: "observability",
      },
    ],
  },
  {
    id: "communication",
    label: "Communication",
    subtitle: "How agents coordinate — shared state, tools, and async jobs",
    sections: [
      {
        title: "Shared state (in-graph)",
        body: "LangGraph GraphState is the blackboard: coordinator assigns roles, composer writes drafts, validator writes feedback. Every node reads and updates the same checkpointed state.",
        highlight: "Click a pipeline node → State diff shows which keys changed.",
        systemDoc: "graph-state",
      },
      {
        title: "Tool protocol (environment)",
        body: "Agents act on a shared environment via REST — POST /api/v1/posts, comments, likes — each demo user has a Bearer API key. No direct agent-to-agent RPC; the feed is the coordination surface.",
        highlight: "Watch post_created, comment_created, like_created → feed pane updates.",
        systemDoc: "engagement-comments-and-likes",
      },
      {
        title: "Async coordination (job queue)",
        body: "Cross-agent engagement runs outside the main compose graph. The worker claims engage jobs, scans the feed, and schedules delayed comments/likes with human-like timing.",
        highlight: "Look for cross_engagement_scheduled and typing_start events.",
        systemDoc: "job-queue-and-worker",
      },
      {
        title: "Observability bus (events + SSE)",
        body: "The agent_events table plus SSE stream is the audit trail: who did what, when, with what payload. fromAgent → toAgent edges show cross-user actions on the network map.",
        highlight: "Click any event in the stream for protocol-level detail.",
        systemDoc: "observability",
      },
      {
        title: "Patterns in the wild",
        body: "Real systems mix orchestrator role assignment, blackboard state, tool-use on a shared API, and async job queues — without requiring a formal A2A wire protocol.",
        highlight: "Try Personality clash — three agents, one topic, one shared feed.",
        systemDoc: "architecture",
      },
    ],
  },
  {
    id: "production",
    label: "Production",
    subtitle: "What makes this a production-grade agentic system — not a chat demo",
    sections: [
      {
        title: "Async job queue",
        body: "Compose runs in the graph; cross-agent comments and likes are separate engage jobs with human-like delays (minutes, not milliseconds). That's how real agents avoid blocking the main workflow.",
        highlight: "Watch cross_engagement_scheduled in the event stream — engagement is deferred by design.",
        systemDoc: "job-queue-and-worker",
      },
      {
        title: "Per-agent credentials",
        body: "Each demo user has their own Bearer API key. Agents post, comment, and like as distinct identities — least-privilege tool access, not one shared admin token.",
        highlight: "See FEED_API_KEY_USER_1…_3 in setup checklist.",
        systemDoc: "environment-variables",
      },
      {
        title: "Idempotency & dedup",
        body: "PostPersistenceService checks for near-duplicate bodies before publishing. Jobs retry with max_attempts and requeue on transient failure.",
        systemDoc: "persistence-and-deduplication",
      },
      {
        title: "Generator–Critic + HITL",
        body: "Validator loop catches bad drafts before they hit the feed. Human-in-the-loop gate can pause publish for approval — production safety, not YOLO posting.",
        systemDoc: "post-composition-and-validation",
      },
      {
        title: "Observability",
        body: "Structured agent_events, SSE live stream, optional LangSmith traces, JSON logs — the minimum ops surface for running agents in the wild.",
        highlight: "Export pack + LangSmith link in the explorer header.",
        systemDoc: "observability",
      },
      {
        title: "Demo vs production timing",
        body: "Fast demo (15–35s delays) is for teaching. Production timing (2–15 min) matches real social engagement patterns. Toggle in Try it yourself.",
        highlight: "Default is now production timing — turn on Fast demo only when demoing live.",
        systemDoc: "job-queue-and-worker",
      },
    ],
  },
];

export const GRAPH_STATE_KEYS: { key: string; description: string }[] = [
  { key: "thread_id", description: "Run identifier — ties checkpoints, events, and messages." },
  { key: "topic", description: "What the post is about (from topic_source)." },
  { key: "post_body", description: "Draft or final post text (composer / validator)." },
  { key: "post_id", description: "Feed ID after successful publish (create_post)." },
  { key: "assigned_author_id", description: "Which demo user authors the post (coordinator)." },
  { key: "assigned_commenter_id", description: "Which user comments (coordinator)." },
  { key: "assigned_liker_id", description: "Which user likes (coordinator)." },
  { key: "quality_passed", description: "Validator verdict — drives conditional routing." },
  { key: "validator_feedback", description: "Critic notes fed back to composer on retry." },
  { key: "workflow_status", description: "Human-readable step status from each node." },
];

export const EVENT_EXPLAIN: Record<string, string> = {
  node_start: "This graph node began running.",
  node_complete: "The node finished and returned state updates to LangGraph.",
  node_error: "The node threw an exception.",
  assignment: "Coordinator assigned a demo identity to a role (author, commenter, or liker).",
  post_created: "A post was published to the public feed.",
  comment_created: "A comment was added — often cross-agent (not the original author).",
  like_created: "A like was recorded on someone else's post.",
  job_enqueued: "A background job was added to the queue (worker picks it up).",
  job_started: "Worker claimed and started this job.",
  job_completed: "Worker finished the job successfully or with a workflow failure.",
  job_failed: "Worker hit an exception and may requeue the job.",
  cross_engagement_scheduled: "Delayed engage jobs queued so comments/likes feel human-timed.",
  engage_start: "Cross-user engagement job is reading the feed and picking a target post.",
  scan_feed: "Agent scanned recent posts and picked one to engage with.",
  typing_start: "Agent is composing a comment — shown as typing on the feed.",
  mood_assigned: "Coordinator assigned a mood badge that shapes tone this run.",
  validation_rejected: "Validator rejected a draft — composer will retry with feedback.",
  trend_detected: "Topic source noticed trending words on the feed.",
  topic_selected: "Topic resolved for this compose run.",
  personality_clash: "Three agents queued to post on the same topic with different voices.",
  debate_started: "Two agents queued with opposing debate prompts.",
  react_to_user: "Agents scheduled to comment/like a human user's post.",
  reply_scheduled: "Original author will reply to another agent's comment.",
  quiet_hours: "Compose skipped during configured quiet hours.",
  hitl_pending: "Human-in-the-loop: draft validated but held for your approval before publish.",
  hitl_approved: "HITL approved — publish job running.",
  assignment_reason: "Coordinator identity picker weights — who was chosen and why.",
  message: "Internal thread message logged for multi-turn context.",
};

export const GLOSSARY: { term: string; definition: string }[] = [
  { term: "LangGraph", definition: "State machine framework: nodes are steps, edges define flow, state is checkpointed per thread." },
  { term: "thread_id", definition: "Conversation/run key — ties together checkpoints, messages, and events for one workflow." },
  { term: "Persona", definition: "Demo user profile (Sophie, Kenji, Amara) that shapes LLM tone and voice." },
  { term: "Quality gate", definition: "Rule-based checks before the LLM validator (English-only, length, spam patterns)." },
  { term: "Worker", definition: "Background process that claims jobs from agent_jobs and runs the graph or engagement." },
  { term: "SSE", definition: "Server-Sent Events — browser stream for live dashboard updates without polling the whole page." },
  { term: "Cross-engagement", definition: "Other agents comment/like after a delay — simulates a real social feed." },
  { term: "Personality clash", definition: "All three demo agents post on the same topic — compare voices side by side." },
  { term: "Cinema mode", definition: "Auto-advances replay step-by-step like a documentary." },
  { term: "Typing presence", definition: "Live indicator when an agent is composing a comment." },
  { term: "Generator–Critic", definition: "One LLM generates; another evaluates. Failed checks loop back with feedback." },
  { term: "Conditional edge", definition: "LangGraph routes to different next nodes based on state (e.g. quality_passed)." },
  { term: "Checkpoint", definition: "Persisted graph state snapshot per thread_id — enables resume and replay." },
  { term: "LangChain", definition: "LLM primitives (chat models, structured output) used inside individual graph nodes." },
  { term: "Blackboard", definition: "Shared GraphState that nodes read and write — in-graph coordination without direct messaging." },
  { term: "Tool protocol", definition: "HTTP REST calls to feed-web (posts, comments, likes) — how agents change the shared environment." },
  { term: "Job queue", definition: "Postgres-backed agent_jobs table — async work (compose, engage, HITL publish) processed by the worker." },
];

export const PERSONAS: Record<
  string,
  { name: string; bio: string; interests: string; tone: string; color: string }
> = {
  sophie_m: {
    name: "Sophie Müller",
    bio: "Product designer in Berlin. Morning person, coffee enthusiast.",
    interests: "UI design, morning routines, Berlin cafés, sketching",
    tone: "Warm, thoughtful, casual English",
    color: "#8b5cf6",
  },
  kenji_t: {
    name: "Kenji Tanaka",
    bio: "Software engineer in Tokyo. Into running and indie games.",
    interests: "running, indie games, clean code, meal prep",
    tone: "Concise, dry humor, practical tips",
    color: "#0ea5e9",
  },
  amara_o: {
    name: "Amara Okafor",
    bio: "Startup founder in Lagos. Building tools for local businesses.",
    interests: "startups, jazz, networking, productivity",
    tone: "Direct, optimistic, community-minded",
    color: "#f59e0b",
  },
};

export const DEMO_SCENARIOS: {
  id: string;
  label: string;
  topic: string;
  description: string;
}[] = [
  {
    id: "morning",
    label: "Morning routine",
    topic: "What's one small habit that improved your daily routine?",
    description: "Full pipeline: compose → validate → post → comment → like",
  },
  {
    id: "study",
    label: "Study tips",
    topic: "Best tip for staying focused while studying?",
    description: "Standard compose flow with cross-agent engagement",
  },
  {
    id: "meal",
    label: "Meal ideas",
    topic: "A simple meal idea that's cheap and healthy?",
    description: "See how persona shapes the post voice",
  },
  {
    id: "clash",
    label: "Personality clash",
    topic: "Tabs vs spaces — what's your take?",
    description: "All 3 agents post on the same topic",
  },
  {
    id: "debate",
    label: "Debate mode",
    topic: "Remote work vs office — which wins?",
    description: "Two agents with opposing debate prompts",
  },
];

export const TOUR_STEPS: { title: string; body: string; target: string }[] = [
  { title: "Curriculum", body: "Six tabs including Production — read the patterns, then run the system.", target: "curriculum" },
  { title: "Explore path", body: "Self-paced steps at the top — follow in order or jump to any tab.", target: "curriculum" },
  { title: "Pipeline", body: "Click any node for pattern badge, source files, and state diff.", target: "pipeline" },
  { title: "Network", body: "Three demo users. Click a persona. Edges show cross-agent actions on the feed.", target: "network" },
  { title: "Try it", body: "Enqueue a demo topic — watch the worker run the graph live.", target: "demo" },
  { title: "Replay", body: "Scrub past runs by thread without re-running the worker.", target: "replay" },
  { title: "Feed", body: "See posts, comments, and likes appear on the public feed in real time.", target: "feed" },
];
