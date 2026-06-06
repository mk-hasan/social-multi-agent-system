"""Coordinator: assign distinct demo identities using SQL long-term usage memory."""

from __future__ import annotations

import random
from typing import Any

from social_multi_agent.domain.identities import get_identity
from social_multi_agent.domain.state import GraphState
from social_multi_agent.domain.usage import ActionKind
from social_multi_agent.lib.agent_events import emit_agent_event
from social_multi_agent.services.identity_picker import IdentityPicker
from social_multi_agent.services.long_term_memory import LongTermMemory
from social_multi_agent.services.short_term_memory import ShortTermMemory

MOODS: dict[str, tuple[str, ...]] = {
    "sophie_m": ("creative", "curious", "cozy"),
    "kenji_t": ("focused", "playful", "tired"),
    "amara_o": ("driven", "reflective", "social"),
}


class CoordinatorService:
    def __init__(
        self,
        picker: IdentityPicker,
        short_term: ShortTermMemory,
        long_term: LongTermMemory,
        db: Any = None,
    ) -> None:
        self._picker = picker
        self._short_term = short_term
        self._long_term = long_term
        self._db = db

    def run(self, state: GraphState) -> dict[str, Any]:
        thread_id = state.get("thread_id") or "default"
        if state.get("assigned_author_id"):
            author_id = state["assigned_author_id"]
            _, authorScores = self._picker.pick_for_role_explain(ActionKind.POST, exclude=())
        else:
            author_id, authorScores = self._picker.pick_for_role_explain(ActionKind.POST, exclude=())

        if state.get("assigned_commenter_id"):
            commenter_id = state["assigned_commenter_id"]
            _, commentScores = self._picker.pick_for_role_explain(
                ActionKind.COMMENT, exclude={author_id},
            )
        else:
            commenter_id, commentScores = self._picker.pick_for_role_explain(
                ActionKind.COMMENT, exclude={author_id},
            )

        if state.get("assigned_liker_id"):
            liker_id = state["assigned_liker_id"]
            _, likerScores = self._picker.pick_for_role_explain(
                ActionKind.LIKE, exclude={author_id, commenter_id},
            )
        else:
            liker_id, likerScores = self._picker.pick_for_role_explain(
                ActionKind.LIKE, exclude={author_id, commenter_id},
            )

        author = get_identity(author_id)
        commenter = get_identity(commenter_id)
        liker = get_identity(liker_id)

        emit_agent_event(
            self._db,
            thread_id=thread_id,
            agent="coordinator",
            event_type="assignment_reason",
            status="info",
            message="Identity picker weights (lower usage → higher weight)",
            payload={
                "author": authorScores,
                "commenter": commentScores,
                "liker": likerScores,
                "chosen": {
                    "author": author.handle,
                    "commenter": commenter.handle,
                    "liker": liker.handle,
                },
            },
        )

        moods: dict[str, str] = {}
        for identity in (author, commenter, liker):
            pool = MOODS.get(identity.handle, ("neutral", "calm", "engaged"))
            mood = random.choice(pool)
            moods[identity.handle] = mood
            emit_agent_event(
                self._db,
                thread_id=thread_id,
                agent=identity.handle,
                event_type="mood_assigned",
                status="info",
                message=f"@{identity.handle} mood: {mood}",
                payload={"handle": identity.handle, "mood": mood},
            )

        summary = (
            f"Assigned author={author.email}, commenter={commenter.email}, "
            f"liker={liker.email} (SQL usage-weighted)."
        )
        print(f"[Coordinator] {summary}")

        out: dict[str, Any] = {
            "assigned_author_id": author_id,
            "assigned_commenter_id": commenter_id,
            "assigned_liker_id": liker_id,
            "workflow_status": "coordinated",
            "agent_moods": moods,
            **self._short_term.patch(state, agent="coordinator", content=summary),
        }
        self._long_term.put_session(
            thread_id,
            "last_assignments",
            {
                "author_id": author_id,
                "commenter_id": commenter_id,
                "liker_id": liker_id,
                "moods": moods,
            },
        )
        return out
