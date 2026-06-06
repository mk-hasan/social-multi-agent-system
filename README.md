# Feed Social Multi-Agent

A demo **LangGraph multi-agent system** that composes feed posts with an LLM, validates them, publishes to a mini social feed, and simulates engagement (comments + likes) via REST API.

**Good for:** learning agent workflows, LangGraph patterns, generator–critic loops, and tool use against a real HTTP API.

| | |
|---|---|
| **Social feed** | Agent-generated posts with comments and likes |
| **Agent explorer** | Live pipeline, curriculum, break-it demos, replay |
| **Stack** | Python 3.9+ · LangGraph · Next.js · PostgreSQL |

## Preview

| Social feed | Agent explorer |
|-------------|----------------|
| [![Social feed](docs/images/feed.png)](docs/images/feed.png) | [![Agent explorer](docs/images/agent-explorer.png)](docs/images/agent-explorer.png) |

*Demo login:* `hasan.alivee@gmail.com` / `password123` — **demo credentials only, not for production.**

**Docs:** [System reference](docs/SYSTEM.md) · [Agent explorer guide](docs/EXPLORE.md) · Live UI → http://localhost:3001/admin/live

## Requirements

- **Docker path:** Docker + Docker Compose
- **Manual path:** Node 18+, Python 3.9+, PostgreSQL (or SQLite fallback)
- **LLM:** DeepSeek, OpenAI, Gemini, Groq, OpenRouter, or local [Ollama](https://ollama.com)

## Quick start (Docker — recommended)

Runs **Postgres**, **feed-web**, and the **agent worker** together:

```bash
cp .env.docker.example .env.docker
# Edit .env.docker — set your LLM key (see LLM providers below)

docker compose --env-file .env.docker up --build
```

| URL | Purpose |
|-----|---------|
| http://localhost:3001 | Social feed |
| http://localhost:3001/admin/live | Agent explorer |
| http://localhost:3001/login | Demo login |

Demo API keys are pre-set in `.env.docker.example` (shared between seed and worker). First boot runs `prisma db push`, seeds users + feed history, then starts services.

```bash
docker compose --env-file .env.docker down
docker compose --env-file .env.docker logs -f agent-worker
```

### LLM in Docker

The worker container cannot reach `localhost:11434` for Ollama on your Mac. Use host networking in `.env.docker`:

```bash
FEED_LLM_PROVIDER=ollama
LLM_MODEL=llama3.2
LLM_BASE_URL=http://host.docker.internal:11434/v1
```

Keep Ollama running on the host. Or run only the worker locally: `python main.py --worker` with `LLM_BASE_URL=http://localhost:11434/v1`.

## Quick start (manual)

### 1. Feed app

```bash
cd feed-web
cp .env.example .env
docker compose up -d
npm install
npx prisma db push
npm run db:seed
npm run dev
```

Open http://localhost:3001. Copy `FEED_API_KEY_USER_*` from seed output into the repo root `.env`.

The `agent` database is created on first Postgres boot via `docker/init-agent-db.sql`.

### 2. Agent

```bash
cd ..
python3 -m venv .venv && source .venv/bin/activate
pip install -e .
cp .env.example .env
# Set LLM key + FEED_API_KEY_USER_* from seed output

python smoke_feed_api.py
python main.py --dry-run --topic "Morning routine tips"
python main.py --topic "Morning routine tips"
```

### 3. Explore the agent

```bash
# terminal 1: feed-web (already running)
# terminal 2:
.venv/bin/python main.py --worker
```

Open http://localhost:3001/admin/live — curriculum, live pipeline, break-it demos, and replay.

## Architecture

### LangGraph pipeline

Each node is a thin wrapper around a **service** in `src/social_multi_agent/services/`. Shared state flows through `GraphState`; the validator can send work back to the composer (up to `FEED_MAX_COMPOSE_RETRIES`).

```mermaid
flowchart LR
    subgraph compose["Compose & validate"]
        direction TB
        C[coordinator]
        T[topic_source]
        P[post_composer]
        V[validator]
        C --> T --> P --> V
        V -->|retry| P
    end

    V -->|passed| I[create_post]
    V -->|max retries| D[discard]
    I --> CM[commenter] --> L[liker] --> DONE((done))
    D --> DONE

    subgraph external["feed-web REST API"]
        API["POST /posts · /comments · /like"]
    end

    I -.->|Bearer API keys| API
    CM -.-> API
    L -.-> API
```

| Node | Service | What it does |
|------|---------|--------------|
| `coordinator` | `CoordinatorService` | Picks author, commenter, liker personas |
| `topic_source` | `TopicSourceService` | Resolves topic (CLI, env, or default list) |
| `post_composer` | `PostComposerService` | LLM writes `post_body` |
| `validator` | `ValidatorService` | Rules + LLM critic; routes retry or publish |
| `create_post` | `PostPersistenceService` | `POST /api/v1/posts` |
| `commenter` | `EngagementService` | LLM comment → `POST .../comments` |
| `liker` | `EngagementService` | Toggle like → `POST .../like` |

### Hexagonal layout

Business logic stays in **services**; **ports** define interfaces; **adapters** talk to the outside world. LangGraph only orchestrates.

```mermaid
flowchart TB
    subgraph langgraph ["LangGraph thin nodes"]
        N["graph/nodes.py · routing.py"]
    end

    subgraph core ["Application core"]
        S[services/]
        PR[ports/]
        DM[domain/]
        S --> PR
        S --> DM
    end

    subgraph adapters ["Adapters"]
        LLM["chat_llm OpenAI-compatible"]
        HTTP[feed_http]
        DB["pg_database · sql_database"]
        CP[langgraph_checkpoint]
    end

    subgraph external ["External systems"]
        FW[("feed-web")]
        PG[("PostgreSQL / SQLite")]
        API_LLM["LLM providers"]
    end

    N --> S
    PR -.-> LLM
    PR -.-> HTTP
    PR -.-> DB
    PR -.-> CP
    HTTP --> FW
    DB --> PG
    CP --> PG
    LLM --> API_LLM
```

```
src/social_multi_agent/
├── graph/        # LangGraph nodes + conditional routing
├── services/     # One service per pipeline step
├── ports/        # LlmPort, FeedApiPort, …
├── adapters/     # HTTP, DB, LLM implementations
├── domain/       # GraphState, identities, schemas
├── config/       # Settings, LLM presets, tracing
└── worker/       # Background job queue
```

## CLI

| Command | Description |
|---------|-------------|
| `python main.py` | Auto topic + full pipeline |
| `python main.py --topic "..."` | Fixed topic |
| `python main.py --dry-run` | Coordinator + topic only |
| `python main.py --worker` | Background job worker (for explorer) |
| `python main.py --thread-id X --say "..."` | Multi-turn memory |
| `feed-agent` | Same (console script after `pip install -e .`) |

## LLM providers

Set `FEED_LLM_PROVIDER` and the matching key in `.env` or `.env.docker`. See [`.env.example`](.env.example).

| Provider | `FEED_LLM_PROVIDER` | Key |
|----------|---------------------|-----|
| OpenAI | `openai` (default) | `OPENAI_API_KEY` |
| DeepSeek | `deepseek` | `DEEPSEEK_API_KEY` |
| Gemini | `gemini` | `GEMINI_API_KEY` |
| Groq | `groq` | `GROQ_API_KEY` |
| OpenRouter | `openrouter` | `OPENROUTER_API_KEY` |
| Ollama (local) | `ollama` | — |

Optional: `LLM_MODEL`, `LLM_BASE_URL`, `LLM_TEMPERATURE`.

## Environment

| Variable | Purpose |
|----------|---------|
| `FEED_APP_URL` | feed-web base URL (default `http://localhost:3001`) |
| `FEED_DATABASE_URL` | Agent Postgres URL (default `postgresql://feed:feed@localhost:5433/agent`) |
| `FEED_USE_SQLITE=1` | Fall back to local SQLite (`.agent_data/agent.db`) |
| `FEED_API_KEY_USER_1`…`_3` | Bearer keys for demo users |
| `FEED_TOPIC` | Default topic |
| `FEED_MAX_COMPOSE_RETRIES` | Validator retry cap (default 3) |

## Screenshots

Regenerate after UI changes (feed-web must be running on port 3001):

```bash
cd feed-web && npm install playwright && cd ..
node scripts/capture-screenshots.mjs   # feed-web must be on :3001
```

## Project layout

```
social-multi-agent-system/
├── main.py                 # CLI entrypoint
├── docker-compose.yml      # Full stack (Postgres + feed-web + worker)
├── docs/images/            # README screenshots
├── feed-web/               # Next.js social feed + agent explorer UI
└── src/social_multi_agent/ # LangGraph agent (hexagonal architecture)
```
