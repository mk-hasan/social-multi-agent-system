#!/usr/bin/env python3
"""Smoke test: feed-web health + optional post with FEED_API_KEY_USER_1."""

from __future__ import annotations

import os
import sys

from dotenv import load_dotenv

load_dotenv()

from social_multi_agent.adapters.feed_http import FeedHttpClient
from social_multi_agent.config.settings import Settings


def main() -> int:
    settings = Settings.from_env()
    client = FeedHttpClient(settings)
    print(f"Feed URL: {settings.app_url}")

    try:
        health = client.health()
        print(f"Health: {health}")
    except Exception as exc:
        print(f"FAIL health: {exc}", file=sys.stderr)
        return 1

    key = os.getenv("FEED_API_KEY_USER_1", "").strip()
    if not key:
        print("SKIP post (FEED_API_KEY_USER_1 not set)")
        return 0

    try:
        post = client.create_post(bearer=key, body="Smoke test post from feed-agent.")
        print(f"Post: {post}")
        post_id = post.get("id")
        if post_id:
            comment = client.create_comment(
                bearer=key,
                post_id=str(post_id),
                body="Smoke comment.",
            )
            like = client.toggle_like(bearer=key, post_id=str(post_id))
            print(f"Comment: {comment}")
            print(f"Like: {like}")
    except Exception as exc:
        print(f"FAIL API: {exc}", file=sys.stderr)
        return 1

    print("OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
