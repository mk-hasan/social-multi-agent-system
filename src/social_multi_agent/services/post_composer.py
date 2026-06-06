"""LLM post composer (replaces crawler for feed workflow)."""

from __future__ import annotations

import os
import random
from typing import Any

from social_multi_agent.domain.identities import get_identity
from social_multi_agent.domain.state import GraphState
from social_multi_agent.lib.llm_trace import pop_llm_metrics
from social_multi_agent.lib.post_quality_gate import assess_post_quality
from social_multi_agent.ports.llm import LlmPort
from social_multi_agent.services.short_term_memory import ShortTermMemory

COMPOSER_SYSTEM = (
    "You write authentic, casual social feed posts for an English-language platform.\n"
    "CRITICAL: Write in English ONLY. Never use Bengali/Bangla script or words.\n"
    "Do not use Hindi, Arabic, Japanese, or any non-English language.\n"
    "Match the author's voice from their persona. "
    "Vary length: sometimes one sentence, sometimes a short paragraph. "
    "Be specific and human — not generic motivational spam. Plain text only."
)


class PostComposerService:
    def __init__(self, llm: LlmPort, short_term: ShortTermMemory) -> None:
        self._llm = llm
        self._short_term = short_term

    def run(self, state: GraphState) -> dict[str, Any]:
        topic = (state.get("topic") or "").strip()
        if not topic:
            return {
                "error_message": "post_composer: missing topic",
                "workflow_status": "compose_failed",
                "retry_count": 1,
                "quality_passed": False,
            }

        author_id = state.get("assigned_author_id") or ""
        identity = get_identity(author_id)
        feedback = (state.get("validator_feedback") or "").strip()
        attempt = state.get("retry_count", 0) + 1
        print(f"[Composer] {identity.email} attempt={attempt}")

        if state.get("inject_failure") == "llm_timeout":
            import time
            time.sleep(2)
            return {
                "error_message": "Injected LLM timeout (teaching demo)",
                "workflow_status": "compose_failed",
                "retry_count": 1,
                "quality_passed": False,
            }

        if state.get("inject_failure") == "force_bad_draft":
            body = "ok"
            gate = assess_post_quality(body)
            return {
                "post_body": body,
                "assigned_author_id": author_id,
                "retry_count": 1,
                "quality_passed": False,
                "workflow_status": "composed",
                "validator_feedback": gate.feedback or "Draft too short (teaching demo)",
                **self._short_term.patch(
                    state, agent="post_composer", content="Injected bad draft for validator retry demo",
                ),
            }

        debate = bool(state.get("debate"))
        user_prompt = (
            f"Topic: {topic}\n\n"
            f"{identity.persona_block()}\n\n"
            f"Write the post in English only.\n\n"
            f"{self._short_term.context_block(state, max_turns=6)}"
        )
        if debate:
            user_prompt += (
                "\n\nThis is DEBATE mode: take a clear stance on the topic. "
                "Be respectful but don't sit on the fence."
            )
        if feedback:
            user_prompt += f"\n\nFix these issues:\n{feedback}"

        system = COMPOSER_SYSTEM
        if os.getenv("FEED_HUMAN_IMPERFECTION", "").strip().lower() in ("1", "true", "yes"):
            if random.random() < 0.25:
                system += (
                    "\nOccasionally include one tiny human imperfection "
                    "(e.g. casual ellipsis or a mild typo you might fix later)."
                )

        body = self._llm.complete_text(
            system=system,
            user=user_prompt,
            max_chars=2000,
            temperature=0.75,
        ).strip()
        metrics = pop_llm_metrics()

        if not body:
            return {
                "error_message": "LLM returned empty post body",
                "workflow_status": "compose_failed",
                "retry_count": 1,
                "quality_passed": False,
                "validator_feedback": "Empty post body",
            }

        gate = assess_post_quality(body)
        if not gate.passed:
            return {
                "post_body": body,
                "assigned_author_id": author_id,
                "retry_count": 1,
                "quality_passed": False,
                "workflow_status": "composed",
                "validator_feedback": gate.feedback,
                "llm_snapshot": {
                    "system": system[:400],
                    "user": user_prompt[:600],
                    "output": body[:400],
                    "metrics": metrics.as_payload() if metrics else None,
                },
                **self._short_term.patch(
                    state,
                    agent="post_composer",
                    content=f"Draft rejected: {gate.feedback[:120]}",
                ),
            }

        return {
            "post_body": body,
            "assigned_author_id": author_id,
            "retry_count": 1,
            "quality_passed": False,
            "workflow_status": "composed",
            "llm_snapshot": {
                "system": system[:400],
                "user": user_prompt[:600],
                "output": body[:400],
                "metrics": metrics.as_payload() if metrics else None,
            },
            **self._short_term.patch(
                state,
                agent="post_composer",
                content=f"Draft: {body[:160]}",
            ),
        }
