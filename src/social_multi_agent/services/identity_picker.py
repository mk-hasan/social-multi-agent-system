"""Weighted random demo-user selection using cross-run usage memory."""

from __future__ import annotations

import random
from datetime import datetime, timezone
from typing import Iterable, Set

from social_multi_agent.domain.identities import (
    DemoIdentity,
    identities_with_api_keys,
)
from social_multi_agent.domain.usage import ActionKind
from social_multi_agent.ports.identity_usage import IdentityUsagePort


class IdentityPicker:
    """Picks identities least-used for each role; records successful actions."""

    def __init__(self, store: IdentityUsagePort) -> None:
        self._store = store

    def pick_for_role(
        self,
        kind: ActionKind,
        *,
        exclude: Iterable[str] = (),
    ) -> str:
        blocked: Set[str] = set(exclude)
        pool = [i for i in identities_with_api_keys() if i.id not in blocked]
        if not pool:
            raise ValueError(
                f"No demo identity available for {kind.value} "
                "(set FEED_API_KEY_USER_1…_3 in .env)"
            )

        weights = [self._weight(kind, identity) for identity in pool]
        chosen = random.choices(pool, weights=weights, k=1)[0]
        return chosen.id

    def pick_for_role_explain(
        self,
        kind: ActionKind,
        *,
        exclude: Iterable[str] = (),
    ) -> tuple[str, list[dict[str, object]]]:
        blocked: Set[str] = set(exclude)
        pool = [i for i in identities_with_api_keys() if i.id not in blocked]
        if not pool:
            raise ValueError(f"No demo identity available for {kind.value}")

        scored: list[dict[str, object]] = []
        weights: list[float] = []
        for identity in pool:
            w = self._weight(kind, identity)
            stats = self._store.get_stats(kind, identity.id)
            weights.append(w)
            scored.append(
                {
                    "id": identity.id,
                    "handle": identity.handle,
                    "weight": round(w, 4),
                    "usageCount": stats.count,
                    "lastUsed": stats.last_at.isoformat() if stats.last_at else None,
                }
            )
        chosen = random.choices(pool, weights=weights, k=1)[0]
        return chosen.id, scored

    def record(self, kind: ActionKind, user_id: str) -> None:
        self._store.record(kind, user_id)

    def _weight(self, kind: ActionKind, identity: DemoIdentity) -> float:
        stats = self._store.get_stats(kind, identity.id)
        weight = 1.0 / (1.0 + stats.count)

        if stats.last_at is None:
            weight *= 4.0
        else:
            hours = (
                _utc_now() - _as_utc(stats.last_at)
            ).total_seconds() / 3600.0
            # More hours since last use → higher weight (up to ~7 days)
            weight *= 1.0 + min(hours, 168.0) / 24.0

        if identity.api_key:
            weight *= 1.25
        elif kind in (ActionKind.POST, ActionKind.COMMENT, ActionKind.LIKE):
            weight *= 0.35

        return max(weight, 0.01)


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)
