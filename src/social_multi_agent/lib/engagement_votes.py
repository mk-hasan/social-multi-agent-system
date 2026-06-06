"""Vote direction from discount % or random when unknown."""

from __future__ import annotations

import random
from typing import Literal

VoteDirection = Literal["up", "down"]


def choose_vote_direction(discount_percent: int | None) -> VoteDirection:
    """
    Higher discount → more likely upvote.
    No discount data → fair random up/down.
    """
    if discount_percent is None:
        return random.choice(["up", "down"])

    roll = random.random()
    if discount_percent >= 30:
        return "up" if roll < 0.92 else "down"
    if discount_percent >= 15:
        return "up" if roll < 0.78 else "down"
    if discount_percent >= 5:
        return "up" if roll < 0.62 else "down"
    return "up" if roll < 0.45 else "down"
