"""The prompt sent to Gemini for [tag] speech must read "Say <style>: <text>" once."""

import asyncio

import httpx

from app.services.tts_service import GeminiVoiceService


class _FakeResponse:
    status_code = 200
    text = ""

    def json(self):
        return {"candidates": [{"content": {"parts": [{"inlineData": {"data": "AAAA"}}]}}]}


def _capture_prompt(monkeypatch, text: str) -> str:
    sent: dict = {}

    class FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *exc):
            return False

        async def post(self, url, json=None):
            sent["json"] = json
            return _FakeResponse()

    monkeypatch.setattr(httpx, "AsyncClient", FakeClient)
    service = GeminiVoiceService()
    service.api_key = "test-key"
    asyncio.run(service.text_to_speech(text))
    return sent["json"]["contents"][0]["parts"][0]["text"]


def test_laugh_tag_builds_a_single_say_prompt(monkeypatch):
    assert _capture_prompt(monkeypatch, "[laugh] hello there") == "Say with a light laugh: hello there"


def test_whisper_tag_builds_a_single_say_prompt(monkeypatch):
    assert _capture_prompt(monkeypatch, "[whisper] it is a secret") == "Say in a soft whisper: it is a secret"
