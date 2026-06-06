"""Dependency injection container (Composition Root)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from social_multi_agent.adapters.database_factory import (
    AgentDatabaseBackend,
    build_agent_database,
    database_label,
)
from social_multi_agent.adapters.feed_http import FeedHttpClient
from social_multi_agent.adapters.langgraph_checkpoint import build_checkpointer
from social_multi_agent.adapters.chat_llm import ChatLlmAdapter
from social_multi_agent.adapters.sql_identity_usage import SqlIdentityUsageStore
from social_multi_agent.adapters.sqlite_langgraph_store import SqliteLangGraphStore
from social_multi_agent.config.settings import Settings, get_settings
from social_multi_agent.services.coordinator import CoordinatorService
from social_multi_agent.services.discard import DiscardService
from social_multi_agent.services.hitl_gate import HitlGateService
from social_multi_agent.services.engagement import EngagementService
from social_multi_agent.services.feed_engagement import FeedEngagementService
from social_multi_agent.services.identity_picker import IdentityPicker
from social_multi_agent.services.long_term_memory import LongTermMemory
from social_multi_agent.services.post_composer import PostComposerService
from social_multi_agent.services.post_persistence import PostPersistenceService
from social_multi_agent.services.short_term_memory import ShortTermMemory
from social_multi_agent.services.topic_source import TopicSourceService
from social_multi_agent.services.validator import ValidatorService


@dataclass
class AgentContainer:
    settings: Settings
    db: AgentDatabaseBackend
    checkpointer: Any
    graph_store: SqliteLangGraphStore
    short_term: ShortTermMemory
    long_term: LongTermMemory
    api: FeedHttpClient
    llm: ChatLlmAdapter
    identity_usage: SqlIdentityUsageStore
    identity_picker: IdentityPicker
    coordinator: CoordinatorService
    topic_source: TopicSourceService
    post_composer: PostComposerService
    validator: ValidatorService
    post_persistence: PostPersistenceService
    engagement: EngagementService
    feed_engagement: FeedEngagementService
    discard: DiscardService
    hitl_gate: HitlGateService


def build_container(settings: Settings | None = None) -> AgentContainer:
    s = settings or get_settings()
    db = build_agent_database(s)
    migrated = db.migrate_identity_json(s.identity_usage_file)
    if migrated:
        print(f"[SQL] Migrated {migrated} identity usage rows from legacy JSON")

    checkpointer = build_checkpointer(s)
    print(f"[DB] Agent persistence: {database_label(db)}")
    graph_store = SqliteLangGraphStore(db)
    short_term = ShortTermMemory(db)
    long_term = LongTermMemory(db)
    usage_store = SqlIdentityUsageStore(db)
    picker = IdentityPicker(usage_store)

    api = FeedHttpClient(s)
    llm = ChatLlmAdapter(s.llm)
    print(f"[LLM] {s.llm.label} @ {s.llm.base_url or 'default'}")

    return AgentContainer(
        settings=s,
        db=db,
        checkpointer=checkpointer,
        graph_store=graph_store,
        short_term=short_term,
        long_term=long_term,
        api=api,
        llm=llm,
        identity_usage=usage_store,
        identity_picker=picker,
        coordinator=CoordinatorService(picker, short_term, long_term, db),
        topic_source=TopicSourceService(short_term, long_term, api, db),
        post_composer=PostComposerService(llm, short_term),
        validator=ValidatorService(llm, short_term, db),
        post_persistence=PostPersistenceService(api, picker, short_term, long_term),
        engagement=EngagementService(api, llm, picker, short_term),
        feed_engagement=FeedEngagementService(api, llm, picker, db),
        discard=DiscardService(short_term, long_term),
        hitl_gate=HitlGateService(short_term, db),
    )
