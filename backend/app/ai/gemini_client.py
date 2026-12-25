"""Thin Google Gemini REST client for grounded narrative generation.

The API key stays server-side: it is read from ``backend/.env`` (``AI_API_KEY``)
and sent only in the ``x-goog-api-key`` request header. Gemini is used purely to
phrase operator-facing narrative from facts calculated by AquaGrid's own
simulation, optimization and analytics engines; it is never the source of a
number, forecast or score.
"""

from __future__ import annotations

import logging
import time

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta"
RETRYABLE_STATUS_CODES = {429, 500, 502, 503, 504}


class GeminiError(RuntimeError):
    """Raised when Gemini is not configured or cannot produce usable text."""


def configured_provider() -> str:
    return (settings.ai_provider or "local").strip().lower()


def gemini_enabled() -> bool:
    return configured_provider() == "gemini" and bool((settings.ai_api_key or "").strip())


def status() -> dict:
    """Safe-to-expose provider metadata (never includes the API key)."""
    provider = configured_provider()
    enabled = gemini_enabled()
    return {
        "provider": provider,
        "model": settings.gemini_model if provider == "gemini" else None,
        "configured": enabled,
    }


def _extract_text(payload: dict) -> str:
    candidates = payload.get("candidates") or []
    if not candidates:
        blocked = (payload.get("promptFeedback") or {}).get("blockReason")
        raise GeminiError(f"Gemini returned no candidates{f' ({blocked})' if blocked else ''}")
    candidate = candidates[0] or {}
    parts = (candidate.get("content") or {}).get("parts") or []
    text = "".join(str(part.get("text", "")) for part in parts if isinstance(part, dict)).strip()
    if not text:
        finish = candidate.get("finishReason")
        raise GeminiError(f"Gemini returned an empty response{f' ({finish})' if finish else ''}")
    return text


def generate_text(
    prompt: str,
    *,
    system_instruction: str | None = None,
    max_output_tokens: int = 700,
    temperature: float = 0.25,
) -> str:
    """Call Gemini ``generateContent`` and return plain text.

    Retries once on transient throttling/unavailability. Raises ``GeminiError``
    with a short, key-free message on any failure so callers can fall back to
    local deterministic templates.
    """
    api_key = (settings.ai_api_key or "").strip()
    if not api_key:
        raise GeminiError("AI_API_KEY is not configured")
    if configured_provider() != "gemini":
        raise GeminiError("AI_PROVIDER is not set to gemini")

    model = (settings.gemini_model or "gemini-2.5-flash").strip()
    url = f"{GEMINI_API_BASE}/models/{model}:generateContent"
    headers = {"x-goog-api-key": api_key, "Content-Type": "application/json"}
    payload = {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": temperature,
            "topP": 0.9,
            "maxOutputTokens": max_output_tokens,
        },
    }
    if system_instruction:
        payload["systemInstruction"] = {"parts": [{"text": system_instruction}]}

    timeout = httpx.Timeout(settings.gemini_timeout_seconds, connect=8.0)
    last_error: str | None = None
    with httpx.Client(timeout=timeout) as client:
        for attempt in range(2):
            try:
                response = client.post(url, headers=headers, json=payload)
            except httpx.HTTPError as exc:
                # Timeouts and network errors: one quick retry, then fail over to templates.
                last_error = f"Gemini request failed ({exc.__class__.__name__})"
                if attempt == 0:
                    time.sleep(0.4)
                    continue
                raise GeminiError(last_error) from exc

            if response.status_code < 400:
                try:
                    return _extract_text(response.json())
                except ValueError as exc:
                    raise GeminiError("Gemini returned invalid JSON") from exc

            detail = ""
            try:
                detail = str((response.json().get("error") or {}).get("message") or "")
            except ValueError:
                detail = response.text[:160]
            detail = " ".join(detail.split())[:180]
            last_error = f"Gemini returned HTTP {response.status_code}{f': {detail}' if detail else ''}"
            if response.status_code in RETRYABLE_STATUS_CODES and attempt == 0:
                time.sleep(0.6)
                continue
            raise GeminiError(last_error)

    raise GeminiError(last_error or "Gemini request failed")
