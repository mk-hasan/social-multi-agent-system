"""Resolve topic for post composer."""

from __future__ import annotations

import os
import random
import re
from typing import Any, Optional

from social_multi_agent.domain.state import GraphState
from social_multi_agent.domain.topics import DEFAULT_TOPICS
from social_multi_agent.lib.agent_events import emit_agent_event
from social_multi_agent.ports.feed_api import FeedApiPort
from social_multi_agent.services.long_term_memory import LongTermMemory
from social_multi_agent.services.short_term_memory import ShortTermMemory

ROOM_TOPICS: dict[str, tuple[str, ...]] = {
    "tech": (
        "What's one underrated dev tool you swear by?",
        "Hot take: tabs vs spaces — why?",
    ),
    "wellness": (
        "What's one small habit that improved your daily routine?",
        "How do you unwind after a long day?",
    ),
    "food": (
        "A simple meal idea that's cheap and healthy?",
        "Best comfort food that still feels light?",
    ),
}


class TopicSourceService:
    def __init__(
        self,
        short_term: ShortTermMemory,
        long_term: LongTermMemory,
        api: Optional[FeedApiPort] = None,
        db: Any = None,
    ) -> None:
        self._short_term = short_term
        self._long_term = long_term
        self._api = api
        self._db = db

    def run(self, state: GraphState) -> dict[str, Any]:
        room = str(state.get("room") or os.getenv("FEED_ROOM", "") or "").strip().lower()
        topic = (state.get("topic") or "").strip()
        if not topic:
            topic = os.getenv("FEED_TOPIC", "").strip()
        if not topic:
            for msg in reversed(state.get("messages") or []):
                if msg.get("role") == "user" and (msg.get("content") or "").strip():
                    topic = msg["content"].strip()
                    break
        if not topic and room and room in ROOM_TOPICS:
            topic = random.choice(ROOM_TOPICS[room])
        if not topic:
            topic = self._trend_aware_topic(state)
        if not topic:
            recent = self._long_term.get_recent_topics(state.get("thread_id") or "default")
            pool = [t for t in DEFAULT_TOPICS if t not in recent]
            topic = random.choice(pool or list(DEFAULT_TOPICS))

        print(f"[Topic Source] {topic[:100]}")
        thread_id = state.get("thread_id") or "default"
        self._long_term.record_topic(thread_id, topic)

        emit_agent_event(
            self._db,
            thread_id=thread_id,
            agent="topic_source",
            event_type="topic_selected",
            status="info",
            message=f"Topic: {topic[:80]}",
            payload={"topic": topic, "room": room or None},
        )

        return {
            "topic": topic,
            "workflow_status": "topic_selected",
            **self._short_term.patch(
                state,
                agent="topic_source",
                content=f"Topic: {topic[:200]}",
            ),
        }

    def _trend_aware_topic(self, state: GraphState) -> str:
        if not self._api:
            return ""
        try:
            feed = self._api.get_feed(limit=15)
            items = feed.get("items") or []
            if not items:
                return ""
            words: dict[str, int] = {}
            for p in items:
                for w in re.findall(r"[a-zA-Z]{4,}", str(p.get("body") or "").lower()):
                    words[w] = words.get(w, 0) + 1
            top = sorted(words.items(), key=lambda x: -x[1])[:3]
            if not top:
                return ""
            keywords = ", ".join(w for w, _ in top)
            topic = f"Everyone's talking about {keywords} — what's your take?"
            emit_agent_event(
                self._db,
                thread_id=state.get("thread_id") or "default",
                agent="topic_source",
                event_type="trend_detected",
                status="info",
                message=f"Trend-aware topic from feed: {keywords}",
                payload={"keywords": [w for w, _ in top]},
            )
            return topic
        except Exception:
            return ""
