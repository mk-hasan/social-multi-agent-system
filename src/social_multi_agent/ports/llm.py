"""Port: structured LLM calls."""

from __future__ import annotations

from typing import Protocol, TypeVar

from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)


class LlmPort(Protocol):
    def complete_json(self, *, system: str, user: str) -> dict: ...

    def complete_structured(
        self, *, system: str, user: str, schema: type[T]
    ) -> T: ...

    def complete_text(
        self,
        *,
        system: str,
        user: str,
        max_chars: int = 2000,
        temperature: float | None = None,
    ) -> str: ...
