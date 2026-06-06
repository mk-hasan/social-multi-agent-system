"""Last LLM call metrics for live dashboard (latency + token estimate)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass
class LlmCallMetrics:
    latency_ms: int = 0
    prompt_chars: int = 0
    output_chars: int = 0
    estimated_tokens: int = 0
    model: str = ""

    def as_payload(self) -> dict[str, Any]:
        return {
            "latencyMs": self.latency_ms,
            "promptChars": self.prompt_chars,
            "outputChars": self.output_chars,
            "estimatedTokens": self.estimated_tokens,
            "model": self.model,
        }


_last: LlmCallMetrics | None = None


def record_llm_call(
    *,
    system: str,
    user: str,
    output: str,
    latency_ms: int,
    model: str = "",
) -> LlmCallMetrics:
    global _last
    prompt_chars = len(system) + len(user)
    output_chars = len(output)
    estimated = (prompt_chars + output_chars) // 4
    _last = LlmCallMetrics(
        latency_ms=latency_ms,
        prompt_chars=prompt_chars,
        output_chars=output_chars,
        estimated_tokens=estimated,
        model=model,
    )
    return _last


def pop_llm_metrics() -> LlmCallMetrics | None:
    global _last
    m = _last
    _last = None
    return m


def peek_llm_metrics() -> LlmCallMetrics | None:
    return _last
