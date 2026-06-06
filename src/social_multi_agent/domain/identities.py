"""Demo user identities with rich personas for human-like posting."""

from __future__ import annotations

from dataclasses import dataclass
import os


@dataclass(frozen=True)
class DemoIdentity:
    id: str
    email: str
    display_name: str
    handle: str
    district: str
    bio: str
    interests: tuple[str, ...]
    tone: str
    api_key_env: str

    @property
    def api_key(self) -> str | None:
        raw = os.getenv(self.api_key_env, "").strip()
        return raw or None

    def persona_block(self) -> str:
        interests = ", ".join(self.interests)
        return (
            f"Name: {self.display_name} (@{self.handle})\n"
            f"Location: {self.district}\n"
            f"Bio: {self.bio}\n"
            f"Interests: {interests}\n"
            f"Voice: {self.tone}\n"
            f"Language: English only — never use Bengali, Bangla, or any non-English language."
        )


DEMO_IDENTITIES: tuple[DemoIdentity, ...] = (
    DemoIdentity(
        "user_1",
        "hasan.alivee@gmail.com",
        "Sophie Müller",
        "sophie_m",
        "Berlin",
        "Product designer in Berlin. Morning person, coffee enthusiast.",
        ("UI design", "morning routines", "Berlin cafés", "sketching"),
        "Warm, thoughtful, occasionally asks questions. Uses casual English.",
        "FEED_API_KEY_USER_1",
    ),
    DemoIdentity(
        "user_2",
        "hasan.alive091@gmail.com",
        "Kenji Tanaka",
        "kenji_t",
        "Tokyo",
        "Software engineer in Tokyo. Into running and indie games.",
        ("running", "indie games", "clean code", "meal prep"),
        "Concise, dry humor, practical tips. Never overly enthusiastic.",
        "FEED_API_KEY_USER_2",
    ),
    DemoIdentity(
        "user_3",
        "hasan.alivee5@gmail.com",
        "Amara Okafor",
        "amara_o",
        "Lagos",
        "Startup founder in Lagos. Building tools for local businesses.",
        ("startups", "jazz", "networking", "productivity"),
        "Direct, optimistic, shares real experiences. Community-minded.",
        "FEED_API_KEY_USER_3",
    ),
)

_ID_MAP = {i.id: i for i in DEMO_IDENTITIES}
_HANDLE_MAP = {i.handle: i for i in DEMO_IDENTITIES}


def identities_with_api_keys() -> tuple[DemoIdentity, ...]:
    with_keys = tuple(i for i in DEMO_IDENTITIES if i.api_key)
    return with_keys if with_keys else DEMO_IDENTITIES


def get_identity(user_id: str) -> DemoIdentity:
    try:
        return _ID_MAP[user_id]
    except KeyError as exc:
        raise KeyError(f"Unknown demo identity: {user_id}") from exc


def get_identity_by_handle(handle: str) -> DemoIdentity | None:
    return _HANDLE_MAP.get(handle.lstrip("@").lower())
