"""Conditional edges (Strategy pattern for validator outcomes)."""

from __future__ import annotations

from typing import Literal

from social_multi_agent.config.settings import Settings
from social_multi_agent.domain.state import GraphState

CREATE_POST = "create_post"
POST_COMPOSER = "post_composer"
DISCARD = "discard"
HITL_GATE = "hitl_gate"

# Legacy names for tests importing old constants
DB_INSERT = CREATE_POST
CRAWLER = POST_COMPOSER


def route_after_validator(
    state: GraphState, settings: Settings
) -> Literal["create_post", "post_composer", "discard", "hitl_gate"]:
    if state.get("inject_failure") == "validator_fail":
        if state.get("retry_count", 0) >= settings.max_compose_retries:
            return DISCARD
        return POST_COMPOSER
    if state.get("quality_passed"):
        if state.get("hitl"):
            return HITL_GATE
        return CREATE_POST
    if state.get("retry_count", 0) >= settings.max_compose_retries:
        return DISCARD
    return POST_COMPOSER
