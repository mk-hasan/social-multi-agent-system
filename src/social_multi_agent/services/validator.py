"""Validator (critic): approve or reject composed feed posts."""

from __future__ import annotations

import logging
from typing import Any

from social_multi_agent.domain.schemas import ValidationVerdict
from social_multi_agent.domain.state import GraphState
from social_multi_agent.lib.agent_events import emit_agent_event
from social_multi_agent.lib.llm_trace import pop_llm_metrics
from social_multi_agent.lib.post_quality_gate import assess_post_quality
from social_multi_agent.lib.structured_log import log_event
from social_multi_agent.ports.llm import LlmPort
from social_multi_agent.services.short_term_memory import ShortTermMemory


class ValidatorService:
    def __init__(self, llm: LlmPort, short_term: ShortTermMemory, db: Any = None) -> None:
        self._llm = llm
        self._short_term = short_term
        self._db = db

    def run(self, state: GraphState) -> dict[str, Any]:
        body = (state.get("post_body") or "").strip()
        topic = (state.get("topic") or "").strip()
        snapshot = state.get("llm_snapshot") or {}

        gate = assess_post_quality(body)
        if not gate.passed:
            passed = False
            feedback = f"Quality gate: {gate.feedback}"
            log_event(
                logging.INFO,
                "post_quality_gate_failed",
                topic=topic,
                reasons=list(gate.reasons),
            )
        else:
            try:
                verdict = self._llm.complete_structured(
                    system=(
                        "You are the Validator for an English-only social feed.\n"
                        "Approve ONLY when the post is written entirely in English, "
                        "on-topic, natural, specific, and not spam.\n"
                        "Always reject Bengali/Bangla (any script or romanized words), "
                        "Hindi, Arabic, or any non-English language.\n"
                        "Reject generic filler, off-topic rants, or AI disclaimers.\n"
                        "Give concrete fix instructions for the composer."
                    ),
                    user=(
                        f"Topic: {topic}\n"
                        f"{self._short_term.context_block(state, max_turns=8)}\n"
                        f"Post body:\n{body}"
                    ),
                    schema=ValidationVerdict,
                )
                passed = verdict.quality_passed
                feedback = verdict.feedback
            except Exception:
                passed = gate.passed and bool(body) and len(body) >= 20
                feedback = (
                    "Post looks valid."
                    if passed
                    else "Need a substantive English-only post (at least 20 characters)."
                )

        if passed and not gate.passed:
            passed = False
            feedback = f"Quality gate: {gate.feedback}"

        metrics = pop_llm_metrics()
        print(f"[Validator] passed={passed} | {feedback[:120]}")

        if not passed:
            emit_agent_event(
                self._db,
                thread_id=state.get("thread_id") or "default",
                agent="validator",
                event_type="validation_rejected",
                status="warning",
                message=f"Rejected: {feedback[:120]}",
                payload={
                    "draftBefore": body[:400],
                    "feedback": feedback[:500],
                    "llmSnapshot": snapshot or None,
                    "metrics": metrics.as_payload() if metrics else None,
                },
            )

        verdict_msg = f"Validation {'passed' if passed else 'failed'}: {feedback[:200]}"
        return {
            "quality_passed": passed,
            "validator_feedback": feedback,
            "workflow_status": "validated" if passed else "validation_failed",
            **self._short_term.patch(state, agent="validator", content=verdict_msg),
        }
