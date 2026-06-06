#!/bin/sh
set -e

if [ -z "${DEEPSEEK_API_KEY:-}" ] && [ -z "${OPENAI_API_KEY:-}" ] && [ -z "${GEMINI_API_KEY:-}" ] && [ -z "${LLM_API_KEY:-}" ] && [ "${FEED_LLM_PROVIDER:-}" != "ollama" ]; then
  echo "[agent-worker] WARN: No LLM API key set — jobs will fail until DEEPSEEK_API_KEY, OPENAI_API_KEY, GEMINI_API_KEY, or similar is in .env.docker"
fi

echo "[agent-worker] Waiting for feed-web at ${FEED_APP_URL}…"
until wget -qO- "${FEED_APP_URL}/api/v1/health" >/dev/null 2>&1; do
  sleep 3
done

echo "[agent-worker] Starting job worker"
exec python main.py --worker
