"""Rules-only quality checks for LLM-composed feed posts."""

from __future__ import annotations

import re
from dataclasses import dataclass

PLACEHOLDER_PATTERNS = (
    r"^lorem ipsum",
    r"^test post",
    r"^placeholder",
    r"^as an ai",
    r"^i cannot",
    r"^\[.*\]$",
)

MIN_LEN = 20
MAX_LEN = 2000
MIN_COMMENT_LEN = 3

_NON_ENGLISH = re.compile(
    r"[\u0980-\u09FF\u0900-\u097F\u0600-\u06FF"
    r"\u4e00-\u9fff\u3040-\u309f\u30a0-\u30ff\uac00-\ud7af]"
)

_ROMAN_BENGALI = re.compile(
    r"\b("
    r"ami|amar|amake|tumi|tomar|apni|apnar|kemon|achi|achen|ache|"
    r"korbo|korchi|korte|parbo|bhalo|valo|shundor|dhonnobad|onek|"
    r"shokale|bikel|bangladesh|bangla|dhaka|gese|geshe|hobe|jodi|"
    r"tahole|kintu|ebong|tarpor|apnake|lagche|lagbe"
    r")\b",
    re.IGNORECASE,
)


def is_english_only(text: str) -> bool:
    trimmed = (text or "").strip()
    if not trimmed:
        return False
    if _NON_ENGLISH.search(trimmed):
        return False
    return len(_ROMAN_BENGALI.findall(trimmed)) < 2


@dataclass(frozen=True)
class PostQualityResult:
    passed: bool
    feedback: str
    reasons: tuple[str, ...] = ()


def _english_reason(text: str) -> str | None:
    if not text:
        return None
    if _NON_ENGLISH.search(text):
        return "must be English only (no non-Latin scripts such as Bengali)"
    if len(_ROMAN_BENGALI.findall(text)) >= 2:
        return "must be English only (no Bangla/Banglish words)"
    return None


def assess_post_quality(body: str) -> PostQualityResult:
    text = (body or "").strip()
    reasons: list[str] = []

    if not text:
        reasons.append("empty body")
    elif len(text) < MIN_LEN:
        reasons.append(f"too short (min {MIN_LEN} chars)")
    elif len(text) > MAX_LEN:
        reasons.append(f"too long (max {MAX_LEN} chars)")

    english_reason = _english_reason(text)
    if english_reason:
        reasons.append(english_reason)

    lower = text.lower()
    for pattern in PLACEHOLDER_PATTERNS:
        if re.search(pattern, lower):
            reasons.append("placeholder or meta text")
            break

    if text and len(set(text.split())) < 4:
        reasons.append("too few distinct words")

    if reasons:
        return PostQualityResult(
            passed=False,
            feedback="; ".join(reasons),
            reasons=tuple(reasons),
        )
    return PostQualityResult(passed=True, feedback="Post looks valid.")


def assess_comment_quality(body: str) -> PostQualityResult:
    text = (body or "").strip()
    reasons: list[str] = []

    if not text:
        reasons.append("empty comment")
    elif len(text) < MIN_COMMENT_LEN:
        reasons.append(f"too short (min {MIN_COMMENT_LEN} chars)")
    elif len(text) > MAX_LEN:
        reasons.append(f"too long (max {MAX_LEN} chars)")

    english_reason = _english_reason(text)
    if english_reason:
        reasons.append(english_reason)

    if reasons:
        return PostQualityResult(
            passed=False,
            feedback="; ".join(reasons),
            reasons=tuple(reasons),
        )
    return PostQualityResult(passed=True, feedback="Comment looks valid.")
