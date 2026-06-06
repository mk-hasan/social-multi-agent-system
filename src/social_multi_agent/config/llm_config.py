"""Resolve LLM provider, model, API key, and base URL from environment."""

from __future__ import annotations

import os
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple


@dataclass(frozen=True)
class LlmSettings:
    provider: str
    api_key: str
    model: str
    base_url: Optional[str]
    temperature: float

    @property
    def label(self) -> str:
        return f"{self.provider}/{self.model}"


# Built-in presets (OpenAI-compatible Chat Completions API).
_PROVIDER_PRESETS: Dict[str, Dict[str, Any]] = {
    "openai": {
        "base_url": "https://api.openai.com/v1",
        "default_model": "gpt-4o-mini",
        "key_envs": ("OPENAI_API_KEY", "LLM_API_KEY"),
    },
    "deepseek": {
        "base_url": "https://api.deepseek.com",
        "default_model": "deepseek-chat",
        "key_envs": ("DEEPSEEK_API_KEY", "LLM_API_KEY", "OPENAI_API_KEY"),
    },
    "groq": {
        "base_url": "https://api.groq.com/openai/v1",
        "default_model": "llama-3.3-70b-versatile",
        "key_envs": ("GROQ_API_KEY", "LLM_API_KEY"),
    },
    "openrouter": {
        "base_url": "https://openrouter.ai/api/v1",
        "default_model": "openai/gpt-4o-mini",
        "key_envs": ("OPENROUTER_API_KEY", "LLM_API_KEY"),
    },
    "gemini": {
        "base_url": "https://generativelanguage.googleapis.com/v1beta/openai/",
        "default_model": "gemini-2.0-flash",
        "key_envs": ("GEMINI_API_KEY", "LLM_API_KEY"),
    },
    "ollama": {
        "base_url": "http://localhost:11434/v1",
        "default_model": "llama3.2",
        "key_envs": ("LLM_API_KEY",),
        "default_key": "ollama",
    },
    "openai_compatible": {
        "base_url": None,
        "default_model": "gpt-4o-mini",
        "key_envs": ("LLM_API_KEY", "OPENAI_API_KEY"),
    },
}


def _first_env(names: Tuple[str, ...]) -> str:
    for name in names:
        val = os.getenv(name, "").strip()
        if val:
            return val
    return ""


def resolve_llm_settings() -> LlmSettings:
    provider = (
        os.getenv("FEED_LLM_PROVIDER")
        or os.getenv("LLM_PROVIDER")
        or "openai"
    ).strip().lower()

    preset = _PROVIDER_PRESETS.get(provider)
    if preset is None:
        known = ", ".join(sorted(_PROVIDER_PRESETS))
        raise ValueError(
            f"Unknown FEED_LLM_PROVIDER={provider!r}. "
            f"Use one of: {known}, or openai_compatible with LLM_BASE_URL."
        )

    api_key = _first_env(tuple(preset["key_envs"]))
    if not api_key and preset.get("default_key"):
        api_key = str(preset["default_key"])

    model = (
        os.getenv("LLM_MODEL")
        or os.getenv("OPENAI_MODEL")
        or preset["default_model"]
    ).strip()

    base_url = (
        os.getenv("LLM_BASE_URL") or os.getenv("OPENAI_BASE_URL") or ""
    ).strip() or preset.get("base_url")

    if provider == "openai_compatible" and not base_url:
        raise ValueError(
            "FEED_LLM_PROVIDER=openai_compatible requires LLM_BASE_URL "
            "(e.g. https://api.deepseek.com or a local v1 endpoint)."
        )

    if not api_key and provider != "ollama":
        key_hint = " or ".join(preset["key_envs"])
        raise ValueError(
            f"LLM API key missing for provider {provider!r}. "
            f"Set one of: {key_hint}."
        )

    temp_raw = os.getenv("LLM_TEMPERATURE", "0.2").strip()
    try:
        temperature = float(temp_raw)
    except ValueError:
        temperature = 0.2

    return LlmSettings(
        provider=provider,
        api_key=api_key,
        model=model,
        base_url=base_url,
        temperature=temperature,
    )
