"""HTTP client for the feed-web REST API."""

from __future__ import annotations

from typing import Any

import httpx

from social_multi_agent.config.settings import Settings


class FeedApiError(Exception):
    def __init__(self, message: str, *, status: int | None = None) -> None:
        super().__init__(message)
        self.status = status


class FeedHttpClient:
    """Implements FeedApiPort against feed-web /api/v1/*."""

    def __init__(self, settings: Settings) -> None:
        self._base = settings.app_url.rstrip("/")
        self._timeout = 30.0

    def _headers(self, bearer: str | None = None) -> dict[str, str]:
        headers = {"Content-Type": "application/json", "Accept": "application/json"}
        if bearer:
            headers["Authorization"] = f"Bearer {bearer}"
        return headers

    def health(self) -> dict[str, Any]:
        with httpx.Client(timeout=self._timeout) as client:
            res = client.get(f"{self._base}/api/v1/health")
            res.raise_for_status()
            return res.json()

    def create_post(self, *, bearer: str, body: str) -> dict[str, Any]:
        with httpx.Client(timeout=self._timeout) as client:
            res = client.post(
                f"{self._base}/api/v1/posts",
                json={"body": body},
                headers=self._headers(bearer),
            )
            if res.status_code >= 400:
                raise FeedApiError(self._error_text(res), status=res.status_code)
            return res.json()

    def create_comment(
        self,
        *,
        bearer: str,
        post_id: str,
        body: str,
        parent_id: str | None = None,
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {"body": body}
        if parent_id:
            payload["parentId"] = parent_id
        with httpx.Client(timeout=self._timeout) as client:
            res = client.post(
                f"{self._base}/api/v1/posts/{post_id}/comments",
                json=payload,
                headers=self._headers(bearer),
            )
            if res.status_code >= 400:
                raise FeedApiError(self._error_text(res), status=res.status_code)
            return res.json()

    def get_feed(
        self,
        *,
        bearer: str | None = None,
        mode: str = "for_you",
        limit: int = 20,
    ) -> dict[str, Any]:
        params = {"limit": str(limit), "mode": mode}
        with httpx.Client(timeout=self._timeout) as client:
            res = client.get(
                f"{self._base}/api/v1/feed",
                params=params,
                headers=self._headers(bearer),
            )
            if res.status_code >= 400:
                raise FeedApiError(self._error_text(res), status=res.status_code)
            return res.json()

    def toggle_like(self, *, bearer: str, post_id: str) -> dict[str, Any]:
        with httpx.Client(timeout=self._timeout) as client:
            res = client.post(
                f"{self._base}/api/v1/posts/{post_id}/like",
                headers=self._headers(bearer),
            )
            if res.status_code >= 400:
                raise FeedApiError(self._error_text(res), status=res.status_code)
            return res.json()

    @staticmethod
    def _error_text(res: httpx.Response) -> str:
        try:
            data = res.json()
            if isinstance(data, dict) and data.get("error"):
                return str(data["error"])
        except Exception:
            pass
        return f"HTTP {res.status_code}: {res.text[:200]}"
