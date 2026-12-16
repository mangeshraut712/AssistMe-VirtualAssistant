"""Regression checks for the merged signing, origin and transfer policies."""

from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.config import AppSettings
from app.core.origins import is_trusted_origin
from app.core.signing_key import get_secret_key
from app.routes import speedtest
from app.services.web_search_service import WebSearchService


@pytest.mark.parametrize("key", ["", "dev-secret-key-change-in-production"])
def test_production_rejects_missing_or_placeholder_secret(monkeypatch, key):
    monkeypatch.setenv("VERCEL_ENV", "production")
    monkeypatch.setenv("SECRET_KEY", key)
    with pytest.raises(ValidationError):
        AppSettings()


def test_development_uses_stable_ephemeral_secret(monkeypatch):
    monkeypatch.delenv("SECRET_KEY", raising=False)
    assert len(get_secret_key()) >= 32
    assert get_secret_key() == get_secret_key()


def test_localhost_and_pages_are_trusted():
    assert is_trusted_origin("http://localhost:5173")
    assert is_trusted_origin("https://mangeshraut712.github.io")
    assert not is_trusted_origin("https://unrelated.example")


def test_speedtest_transfer_limits_do_not_charge_latency_probes(monkeypatch):
    assert speedtest.MAX_DOWNLOAD_BYTES == 25 * 1024 * 1024
    assert speedtest.MAX_UPLOAD_BYTES == 25 * 1024 * 1024
    monkeypatch.setattr(speedtest, "_RATE_MAX", 1)
    monkeypatch.setattr(speedtest, "_rate_hits", type(speedtest._rate_hits)(list))
    app = FastAPI()
    app.include_router(speedtest.router)
    with TestClient(app) as client:
        assert client.get("/api/speedtest/download?size=1024").status_code == 200
        assert client.post("/api/speedtest/upload", content=b"sample").status_code == 429
        assert client.head("/api/speedtest/ping").status_code == 200


def test_fallback_marks_unavailable():
    result = WebSearchService()._fallback_results("local example")[0]
    assert result["title"] == "Search Unavailable"
    assert result["unavailable"] and not result["url"]


def test_edge_routes_share_guards_without_wildcard_cors():
    repo = Path(__file__).resolve().parents[2]
    for name in ("gemini/key.js", "xai/key.js", "chat.js", "tts.js", "images/generate.js"):
        source = (repo / "api" / name).read_text(encoding="utf-8")
        assert ("guardSensitiveRequest" if name.endswith("/key.js") else "guardApiRequest") in source
        assert "Access-Control-Allow-Origin': '*'" not in source
    config = repo / "vercel.json"
    if config.exists():
        assert '"source": "/api/(.*)"' not in config.read_text(encoding="utf-8")
