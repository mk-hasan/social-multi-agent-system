"""Tests for post quality gate rules."""

from social_multi_agent.lib.post_quality_gate import assess_post_quality


def test_rejects_empty():
    r = assess_post_quality("")
    assert not r.passed


def test_rejects_too_short():
    r = assess_post_quality("Too short")
    assert not r.passed


def test_accepts_substantive_post():
    body = (
        "I started waking up 20 minutes earlier to plan my day, "
        "and it really helped me feel less rushed before class."
    )
    r = assess_post_quality(body)
    assert r.passed


def test_rejects_non_english():
    body = (
        "আমি সকালে উঠে চা খাই এবং তারপর একটু হাঁটি — এটা আমার দৈনন্দিন রুটিন।"
    )
    r = assess_post_quality(body)
    assert not r.passed
    assert "English" in r.feedback


def test_rejects_romanized_bengali():
    body = "Ami shokale uthe chai khai — eta amar daily routine."
    r = assess_post_quality(body)
    assert not r.passed
    assert "English" in r.feedback


def test_rejects_placeholder():
    r = assess_post_quality("Test post placeholder for debugging only please ignore")
    assert not r.passed
