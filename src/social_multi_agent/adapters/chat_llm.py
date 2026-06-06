"""OpenAI-compatible chat LLM (OpenAI, DeepSeek, Groq, Ollama, custom base URL)."""

from __future__ import annotations

import json
import re
import time
from typing import Any, TypeVar

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_core.output_parsers import JsonOutputParser
from langchain_openai import ChatOpenAI
from pydantic import BaseModel

from social_multi_agent.config.llm_config import LlmSettings
from social_multi_agent.lib.llm_trace import record_llm_call

T = TypeVar("T", bound=BaseModel)


def build_chat_model(settings: LlmSettings) -> BaseChatModel:
    """Factory: any provider with an OpenAI-style /chat/completions API."""
    kwargs: dict[str, Any] = {
        "model": settings.model,
        "temperature": settings.temperature,
    }
    if settings.api_key:
        kwargs["api_key"] = settings.api_key
    if settings.base_url:
        kwargs["base_url"] = settings.base_url
    return ChatOpenAI(**kwargs)


class ChatLlmAdapter:
    """Implements LlmPort via LangChain ChatOpenAI + configurable base_url."""

    def __init__(self, settings: LlmSettings) -> None:
        self._settings = settings
        self._model: BaseChatModel | None = None

    @property
    def settings(self) -> LlmSettings:
        return self._settings

    @property
    def model(self) -> BaseChatModel:
        if self._model is None:
            self._model = build_chat_model(self._settings)
        return self._model

    def complete_json(self, *, system: str, user: str) -> dict:
        raw = self._invoke(system, user)
        parsed = JsonOutputParser().parse(raw)
        if isinstance(parsed, dict):
            return parsed
        return json.loads(str(parsed))

    def complete_structured(self, *, system: str, user: str, schema: type[T]) -> T:
        parser = JsonOutputParser(pydantic_object=schema)
        raw = self._invoke(system, user)
        try:
            return schema.model_validate(parser.parse(raw))
        except Exception:
            return schema.model_validate(self._extract_json_object(raw))

    def complete_text(
        self,
        *,
        system: str,
        user: str,
        max_chars: int = 2000,
        temperature: float | None = None,
    ) -> str:
        return self._invoke(system, user, temperature=temperature)[:max_chars]

    def _invoke(
        self, system: str, user: str, *, temperature: float | None = None
    ) -> str:
        model = self.model
        if temperature is not None:
            model = build_chat_model(
                LlmSettings(
                    provider=self._settings.provider,
                    api_key=self._settings.api_key,
                    model=self._settings.model,
                    base_url=self._settings.base_url,
                    temperature=temperature,
                )
            )
        t0 = time.perf_counter()
        msg = model.invoke(
            [SystemMessage(content=system), HumanMessage(content=user)]
        )
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        content = msg.content
        if isinstance(content, str):
            out = content.strip()
        elif isinstance(content, list):
            parts = []
            for block in content:
                if isinstance(block, str):
                    parts.append(block)
                elif isinstance(block, dict) and block.get("type") == "text":
                    parts.append(str(block.get("text", "")))
            out = "".join(parts).strip()
        else:
            out = str(content).strip()
        record_llm_call(
            system=system,
            user=user,
            output=out,
            latency_ms=elapsed_ms,
            model=self._settings.model,
        )
        return out

    @staticmethod
    def _extract_json_object(text: str) -> dict:
        text = text.strip()
        fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", text)
        if fence:
            text = fence.group(1).strip()
        start = text.find("{")
        end = text.rfind("}")
        if start >= 0 and end > start:
            text = text[start : end + 1]
        return json.loads(text)
