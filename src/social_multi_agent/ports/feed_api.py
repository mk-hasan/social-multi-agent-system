"""Port: Feed app HTTP API (Adapter implements this)."""

from __future__ import annotations

from typing import Any, Protocol


class FeedApiPort(Protocol):
    def health(self) -> dict[str, Any]: ...

    def create_post(self, *, bearer: str, body: str) -> dict[str, Any]: ...

    def create_comment(
        self,
        *,
        bearer: str,
        post_id: str,
        body: str,
        parent_id: str | None = None,
    ) -> dict[str, Any]: ...

    def toggle_like(self, *, bearer: str, post_id: str) -> dict[str, Any]: ...

    def get_feed(
        self,
        *,
        bearer: str | None = None,
        mode: str = "for_you",
        limit: int = 20,
    ) -> dict[str, Any]: ...
