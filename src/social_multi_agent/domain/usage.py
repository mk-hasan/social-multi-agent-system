"""Usage tracking for demo identity rotation."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from enum import Enum


class ActionKind(str, Enum):
    """Which role consumed a demo identity."""

    POST = "posts"
    COMMENT = "comments"
    LIKE = "likes"


@dataclass
class RoleUsageStats:
    count: int = 0
    last_at: datetime | None = None
