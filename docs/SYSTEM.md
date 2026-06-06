# Feed Social Multi-Agent — System Documentation

Portable LangGraph workflow that composes LLM text posts, validates them, publishes to **feed-web** (`POST /api/v1/posts`), and simulates social engagement (comment + like) using per-user Bearer API keys.

This document is the full reference for architecture, configuration, CLI usage, memory, and operations. For a quick start, see [README.md](../README.md) and [feed-web/README.md](../feed-web/README.md).

---

## Table of contents

1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Workflow pipeline](#workflow-pipeline)
4. [Project layout](#project-layout)
5. [Installation](#installation)
6. [CLI reference](#cli-reference)
7. [Environment variables](#environment-variables)
8. [Graph state](#graph-state)
9. [Memory model](#memory-model)
10. [Post composition and validation](#post-composition-and-validation)
11. [Persistence and deduplication](#persistence-and-deduplication)
12. [Engagement (comments and likes)](#engagement-comments-and-likes)
13. [Job queue and worker](#job-queue-and-worker)
14. [Observability](#observability)
15. [LangGraph Studio](#langgraph-studio)
16. [Testing](#testing)
17. [Troubleshooting](#troubleshooting)

---

## Overview

The agent automates a repeatable feed-posting loop:

1. Pick or accept a topic (CLI `--topic`, env `FEED_TOPIC`, user message, or default list).
2. Compose a text post with an LLM (persona from assigned author identity).
3. Validate the post (rules-only quality gate + optional LLM critic).
4. Publish via feed-web REST API (`POST /api/v1/posts`).
5. Comment and like the new post as separate demo users.

The system is **self-contained**: run `feed-web` locally (or point at a deployed instance), set `.env`, and run the Python agent over HTTP.

**Entry points**

| Command | Description |
|---------|-------------|
| `python main.py` | Primary CLI |
| `python -m social_multi_agent` | Same as above |
| `feed-agent` | Console script after `pip install -e .` |
| `langgraph dev` | Local LangGraph Studio UI |

---

## Architecture

Hexagonal architecture (ports and adapters) with a thin LangGraph layer.

```mermaid
flowchart TB
    subgraph cli ["CLI / Worker"]
        main["main.py / cli.py"]
        worker["worker/runner.py"]
    end

    subgraph langgraph ["LangGraph"]
        coord[coordinator]
        topic[topic_source]
        compose[post_composer]
        val[validator]
        insert[create_post]
        comment[commenter]
        liker[liker]
        discard[discard]
    end

    subgraph svc ["Services"]
        S1[CoordinatorService]
        S2[TopicSourceService]
        S3[PostComposerService]
        S4[ValidatorService]
        S5[PostPersistenceService]
        S6[EngagementService]
    end

    subgraph adapters ["Adapters"]
        HTTP[FeedHttpClient]
        LLM[ChatLlmAdapter]
        SQL[AgentDatabase]
    end

    main --> langgraph
    worker --> langgraph
    langgraph --> svc
    svc --> adapters
    SQL --> PG[("Postgres agent DB")]
    HTTP --> API["feed-web /api/v1"]
```

| Pattern | Where |
|---------|-------|
| Hexagonal (ports & adapters) | `ports/*` + `adapters/*` |
| Dependency injection | `container.build_container()` |
| Service layer | `services/*` |
| Factory | `graph/builder.py` |
| Strategy | `routing.py`, `IdentityPicker` |
| Short-term memory | `GraphState.messages` + LangGraph `SqliteSaver` |
| Long-term memory | Postgres (`FEED_DATABASE_URL`) or SQLite fallback |

---

## Workflow pipeline

```mermaid
flowchart LR
    A[coordinator] --> B[topic_source]
    B --> C[post_composer]
    C --> D[validator]
    D -->|quality_passed| E[create_post]
    D -->|retry_count < max| C
    D -->|max retries| F[discard]
    E --> G[commenter]
    G --> H[liker]
    H --> I([END])
    F --> I
```

### Node responsibilities

| Node | Service | Purpose |
|------|---------|---------|
| **coordinator** | `CoordinatorService` | Assigns distinct demo users (author, commenter, liker) via usage-weighted rotation |
| **topic_source** | `TopicSourceService` | Resolves topic from CLI, env, messages, or `DEFAULT_TOPICS` |
| **post_composer** | `PostComposerService` | LLM writes `post_body`; applies validator feedback on retry |
| **validator** | `ValidatorService` | Post quality gate (rules) + LLM verdict |
| **create_post** | `PostPersistenceService` | `POST /api/v1/posts` with author's Bearer key |
| **commenter** | `EngagementService.comment` | LLM comment → `POST .../comments` |
| **liker** | `EngagementService.like` | Toggle like → `POST .../like` |
| **discard** | `DiscardService` | Records failure, sets `workflow_status` |

### Validator routing

After `validator`, `route_after_validator` in `graph/routing.py`:

- **`quality_passed`** → `create_post`
- **`retry_count >= FEED_MAX_COMPOSE_RETRIES`** (default 3) → `discard`
- Otherwise → back to `post_composer` with `validator_feedback`

---

## Project layout

```
social-multi-agent-system/
├── main.py
├── smoke_feed_api.py          # Health + optional post smoke test
├── langgraph.json
├── .env / .env.example
├── feed-web/                  # Next.js feed app (port 3001)
│   ├── prisma/schema.prisma
│   └── src/app/api/v1/        # REST API for UI + agents
├── docs/SYSTEM.md
└── src/social_multi_agent/
    ├── cli.py
    ├── container.py
    ├── config/
    ├── domain/                # GraphState, identities, topics
    ├── ports/feed_api.py
    ├── adapters/feed_http.py
    ├── services/              # topic_source, post_composer, validator, …
    ├── graph/
    └── worker/
```

---

## Installation

Requires **Python 3.9+**.

### Feed app

```bash
cd feed-web
cp .env.example .env
docker compose up -d
npm install
npx prisma db push
npm run db:seed
npm run dev
```

Open http://localhost:3001. Copy `FEED_API_KEY_USER_*` from seed output.

### Agent

```bash
cd ..
python3 -m venv .venv && source .venv/bin/activate
pip install -e .
cp .env.example .env
# Set FEED_APP_URL, FEED_API_KEY_USER_*, LLM keys

python smoke_feed_api.py
python main.py --dry-run --topic "Morning routine tips"
python main.py --topic "Morning routine tips"
```

---

## CLI reference

### Basic runs

```bash
python main.py                                    # Auto topic + full pipeline
python main.py --topic "What's a good habit?"     # Fixed topic
python main.py --dry-run                          # coordinator + topic_source only
python main.py --json-only                        # JSON output only
```

### Conversation threads

```bash
python main.py --thread-id batch-1 --say "Focus on student habits"
python main.py --thread-id batch-1 --resume --say "Try a shorter post"
```

### Identity usage

```bash
python main.py --show-identity-usage
python main.py --reset-identity-usage
```

### Job queue

```bash
python main.py --enqueue --topic "Evening wind-down tips"
python main.py --worker-once
python main.py --worker --worker-poll 5 --worker-max 10
```

### Exit codes

CLI exits **1** when `workflow_status` is `discarded`, `insert_failed`, `compose_failed`, or `insert_rejected`.

---

## Environment variables

### Core

| Variable | Default | Purpose |
|----------|---------|---------|
| `FEED_APP_URL` | `http://localhost:3001` | feed-web base URL |
| `FEED_TOPIC` | — | Default topic when CLI `--topic` unset |
| `FEED_MAX_COMPOSE_RETRIES` | `3` | Validator → composer retry cap |
| `FEED_DATABASE_URL` | `postgresql://feed:feed@localhost:5433/agent` | Agent memory + LangGraph checkpoints |
| `FEED_USE_SQLITE` | — | Set `1` to use SQLite instead of Postgres |
| `FEED_SQL_DATABASE` | `.agent_data/agent.db` | SQLite path (when `FEED_USE_SQLITE=1`) |
| `FEED_THREAD_ID` | auto UUID | Default conversation thread |

### LLM

| Variable | Purpose |
|----------|---------|
| `FEED_LLM_PROVIDER` | `deepseek`, `openai`, `groq`, `openrouter`, `ollama`, … |
| `DEEPSEEK_API_KEY` / `OPENAI_API_KEY` / `LLM_API_KEY` | Provider API key |
| `LLM_MODEL` | Model id |
| `LLM_BASE_URL` | Custom OpenAI-compatible endpoint |

### Demo user API keys

From `cd feed-web && npm run db:seed`:

| Env var | Demo user |
|---------|-----------|
| `FEED_API_KEY_USER_1` | hasan.alivee@gmail.com |
| `FEED_API_KEY_USER_2` | hasan.alive091@gmail.com |
| `FEED_API_KEY_USER_3` | hasan.alivee5@gmail.com |

### LangSmith

```bash
FEED_LANGSMITH=1
LANGSMITH_API_KEY=lsv2_pt_...
LANGCHAIN_PROJECT=feed-social-agent
```

See [.env.example](../.env.example) for the full list.

---

## Graph state

`GraphState` (`domain/state.py`) is checkpointed per `thread_id`.

| Field | Description |
|-------|-------------|
| `thread_id` | Conversation / checkpoint key |
| `messages` | Short-term turn history |
| `topic` | Post topic |
| `post_body` | Composed post text |
| `post_id` | Created feed post id |
| `assigned_author_id` | Demo user for posting |
| `assigned_commenter_id` | Demo user for comments |
| `assigned_liker_id` | Demo user for likes |
| `validator_feedback` | Rejection reason or fix instructions |
| `quality_passed` | Validator approval |
| `retry_count` | Compose retries (additive reducer) |
| `workflow_status` | Final status (`liked`, `posted`, `discarded`, …) |
| `error_message` | Failure detail |

---

## Memory model

Postgres default: database `agent` on the feed-web Postgres instance (port 5433). LangGraph checkpoint tables (`checkpoints`, `checkpoint_writes`, …) live alongside agent memory tables (`identity_usage`, `long_term_memory`, `thread_messages`, `agent_jobs`).

Set `FEED_USE_SQLITE=1` to fall back to `.agent_data/agent.db` (no Postgres required).

| Table | Purpose |
|-------|---------|
| `identity_usage` | Per-user post/comment/like counts for fair rotation |
| `long_term_memory` | Namespaced key-value (recent topics, workflow notes) |
| `post_submissions` | Post body deduplication |
| `agent_jobs` | Background job queue |
| LangGraph checkpoints | Full graph state per `thread_id` |

---

## Post composition and validation

### Composition

`PostComposerService` prompts the LLM with the author's persona (`domain/identities.py`) and topic. On retry, `validator_feedback` is injected into the prompt.

### Quality gate (rules only)

`lib/post_quality_gate.py`:

- Non-empty body, 20–2000 characters
- Rejects placeholder/meta patterns (`lorem ipsum`, `test post`, `as an ai`, …)
- Minimum distinct word count

### LLM validator

Structured verdict via Pydantic. Failed validation increments `retry_count` and routes back to `post_composer`.

---

## Persistence and deduplication

`PostPersistenceService`:

1. Checks dedup (recent identical or near-duplicate bodies).
2. `POST /api/v1/posts` with author's Bearer key.
3. Records submission and sets `post_id`.

---

## Engagement (comments and likes)

After `create_post`:

1. **commenter** — LLM generates a casual comment; posts via `POST /api/v1/posts/{id}/comments`.
2. **liker** — toggles like via `POST /api/v1/posts/{id}/like`.

`IdentityPicker` ensures the three roles use distinct demo users when possible.

---

## Job queue and worker

| Field | Value |
|-------|-------|
| `job_type` | `compose_post` |
| `payload` | `{ "topic": "..." }` |

```bash
python main.py --enqueue --topic "Study tips"
python main.py --worker-once
```

---

## Observability

```bash
export FEED_JSON_LOGS=1
export FEED_LOG_LEVEL=INFO
python main.py --topic "..."
```

LangSmith: enable `FEED_LANGSMITH=1` or `LANGCHAIN_TRACING_V2=true`. Graph trace:

`coordinator → topic_source → post_composer → validator → create_post → commenter → liker`

---

## LangGraph Studio

```bash
pip install -U "langgraph-cli[inmem]"
langgraph dev
```

Graph id: **`feed_social_agent`**

Factory: `src/social_multi_agent/graph/studio.py:graph`

---

## Testing

```bash
python -m pytest src/social_multi_agent/lib/__tests__/post_quality_gate_test.py -q
python smoke_feed_api.py
```

---

## Troubleshooting

| Issue | Fix |
|-------|-----|
| `Connection refused` on health | Start feed-web: `cd feed-web && npm run dev` |
| `FEED_API_KEY_USER_* not set` | Run `npm run db:seed` and copy keys to `.env` |
| LLM key error | Set `DEEPSEEK_API_KEY` or matching provider key |
| Post discarded after retries | Check `validator_feedback` in JSON output |
| Wrong app URL | Set `FEED_APP_URL=http://localhost:3001` |
