"""Port: persist demo-user usage per action kind."""

from __future__ import annotations

from typing import Protocol

from social_multi_agent.domain.usage import ActionKind, RoleUsageStats


class IdentityUsagePort(Protocol):
    def get_stats(self, kind: ActionKind, user_id: str) -> RoleUsageStats: ...

    def record(self, kind: ActionKind, user_id: str) -> None: ...

    def snapshot(self) -> dict[str, dict[str, RoleUsageStats]]: ...
