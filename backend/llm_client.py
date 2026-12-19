"""
Shared LLM HTTP request builder supporting both local LM Studio (OpenAI-compatible)
and department NeuroAdapter (/api/generate with type=llamacpp).
Pure Python stdlib — zero third-party dependencies.
"""

from __future__ import annotations

import json
import urllib.request
from typing import Any


LIVE_LLM_PROVIDERS = ("lmstudio", "neuroadapter")


def is_live_llm_provider(cfg: dict[str, Any]) -> bool:
    return str(cfg.get("provider") or "").strip().lower() in LIVE_LLM_PROVIDERS


def resolve_llm_endpoint(cfg: dict[str, Any]) -> str:
    provider = str(cfg.get("provider") or "neuroadapter").strip().lower()
    default_url = (
        "https://vegastage.ru/neuroadapter/api/generate"
        if provider == "neuroadapter"
        else "http://127.0.0.1:1234/v1"
    )
    base_url = str(cfg.get("baseUrl") or default_url).strip().rstrip("/")
    if provider == "neuroadapter":
        if base_url.endswith("/api/generate"):
            return base_url
        return base_url + "/api/generate"
    if base_url.endswith("/chat/completions"):
        return base_url
    return base_url + "/chat/completions"


def build_llm_request(cfg: dict[str, Any], payload: dict[str, Any]) -> urllib.request.Request:
    provider = str(cfg.get("provider") or "neuroadapter").strip().lower()
    url = resolve_llm_endpoint(cfg)
    body = dict(payload)

    if provider == "neuroadapter":
        body["type"] = str(cfg.get("neuroType") or "llamacpp").strip() or "llamacpp"
        # NeuroAdapter uses standard OpenAI stream/non-stream without stream_options
        body.pop("stream_options", None)

    headers = {
        "Content-Type": "application/json",
        "User-Agent": "AI-Skills-Interview/1.0",
    }
    if provider == "lmstudio":
        headers["ngrok-skip-browser-warning"] = "true"
    api_key = str(cfg.get("apiKey") or "").strip()
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"

    return urllib.request.Request(
        url,
        data=json.dumps(body, ensure_ascii=False).encode("utf-8"),
        headers=headers,
        method="POST",
    )


def provider_display_name(cfg: dict[str, Any]) -> str:
    provider = str(cfg.get("provider") or "neuroadapter").strip().lower()
    model = str(cfg.get("model") or "qwen3.6-35b-a3b-code").strip()
    if provider == "neuroadapter":
        return f"NeuroAdapter ({model})"
    return f"LM Studio ({model})"
