# Agent explorer — self-guided learning

Interactive dashboard for understanding **agentic AI**, **design patterns**, **agent communication**, **LangGraph**, and **LangChain** — by running the system yourself, not in a classroom.

**Open:** http://localhost:3001/admin/live · **Samples:** `?thread=sample` (happy path) · `?thread=sample-retry` (validator loop)

## Prerequisites

1. **feed-web** running: `cd feed-web && npm run dev` (port 3001)
2. **Agent worker** running: `.venv/bin/python main.py --worker`
3. **Agent DB** reachable via `AGENT_DATABASE_URL` in `feed-web/.env`
4. Demo user API keys in root `.env` (`FEED_API_KEY_USER_1` … `_3`)

Optional: LangSmith — `LANGCHAIN_TRACING_V2=true`, `LANGCHAIN_API_KEY`, `FEED_LANGSMITH=1`

## How to explore

1. Open **Start here** (or pick **Sample run** in Replay) — watch a bundled run with no worker.
2. Read the **Explore curriculum** tabs at the top (Agents, LangGraph, Patterns, LangChain, **Communication**).
3. Follow the **Self-paced explore path** — each step has an **action button**.
4. Start the worker, then **Enqueue post** or pick a demo scenario.
4. Click pipeline nodes for pattern badges, source files, and GraphState diffs.
5. Use **Break it** to see failure paths (validator retry, timeout, HITL, etc.).
6. **Replay** a thread in cinema mode; **Export pack** for offline reading.

## What each area teaches

| Area | Concepts |
|------|----------|
| **Agents 101** | Goal-driven loops, tools, memory, multi-agent personas |
| **LangGraph** | StateGraph, nodes, conditional edges, checkpoints, replay |
| **Design patterns** | Orchestrator, Generator–Critic, tool use, worker queue |
| **LangChain** | LLM adapter, structured output, tracing inside nodes |
| **Communication** | Shared state, REST tool protocol, async job queue, event bus |

## Agent communication (three layers)

This system does **not** use direct agent-to-agent RPC. Coordination happens through:

1. **Shared state** — LangGraph `GraphState` is the blackboard (coordinator → composer → validator).
2. **Tool protocol** — Agents act on a shared feed via REST (`POST /api/v1/posts`, comments, likes) with per-user Bearer keys.
3. **Async jobs** — Cross-agent engagement (delayed comments/likes) runs on the worker queue outside the main compose graph.

Watch `cross_engagement_scheduled`, `comment_created`, and `fromAgent → toAgent` on the network map.

## Break-it demos

| Button | What happens |
|--------|----------------|
| Validator retry | Too-short draft → composer ↔ validator loop |
| LLM timeout | `compose_failed` |
| API 401 | Publish step fails (tool use error) |
| Quiet hours | Skipped when `FEED_QUIET_HOURS` set and no `demo_fast` |
| Empty feed engage | Engage job with no valid post |
| Human-in-the-loop | Pauses at `hitl_gate` — click **Approve & publish** |

## Multi-agent scenarios

| Scenario | What to observe |
|----------|-----------------|
| Full compose | Author posts → commenter → liker (sequential handoff) |
| Personality clash | Three personas, same topic, shared feed |
| Debate | Two opposing prompts on one topic |
| Engage feed | Worker scans feed and picks a post to engage |

## LangGraph Studio vs explorer

| Tool | Use for |
|------|---------|
| `langgraph dev` | Static graph structure in LangGraph Studio |
| `/admin/live` | Live runtime, feed output, events, curriculum |

## Source files

Click any pipeline node in the dashboard for paths under `src/social_multi_agent/`.

## Troubleshooting

| Issue | Fix |
|-------|-----|
| No events | Check `AGENT_DATABASE_URL`; is the worker running? |
| No checkpoints | Run at least one compose job for that `thread_id` |
| Nodes stay idle | Worker not processing — `.venv/bin/python main.py --worker` |
| No posts on feed | API keys in `.env`; feed-web on same port as `FEED_APP_URL` |

## Related docs

- [SYSTEM.md](./SYSTEM.md) — full architecture reference
- [README.md](../README.md) — quick start
