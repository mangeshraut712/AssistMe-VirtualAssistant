"""The prompt sent to Gemini for [tag] speech must read "Say <style>: <text>" once."""
# pylint: disable=unused-argument,too-few-public-methods

import asyncio

import httpx

from app.services.tts_service import GeminiVoiceService


class _FakeResponse:
    """Successful Gemini TTS response carrying one audio part."""

    status_code = 200
    text = ""

    def json(self):
        """Return a minimal audio payload."""
        return {"candidates": [{"content": {"parts": [{"inlineData": {"data": "AAAA"}}]}}]}


def _capture_prompt(monkeypatch, text: str) -> str:
    sent: dict = {}

    class FakeClient:
        """httpx.AsyncClient stand-in that records the posted payload."""

        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *exc):
            return False

        async def post(self, url, json=None):
            """Record the payload instead of calling the network."""
            sent["json"] = json
            return _FakeResponse()

    monkeypatch.setattr(httpx, "AsyncClient", FakeClient)
    service = GeminiVoiceService()
    service.api_key = "test-key"
    asyncio.run(service.text_to_speech(text))
    return sent["json"]["contents"][0]["parts"][0]["text"]


def test_laugh_tag_builds_a_single_say_prompt(monkeypatch):
    """[laugh] becomes one 'Say with a light laugh:' prefix."""
    prompt = _capture_prompt(monkeypatch, "[laugh] hello there")
    assert prompt == "Say with a light laugh: hello there"


def test_whisper_tag_builds_a_single_say_prompt(monkeypatch):
    """[whisper] becomes one 'Say in a soft whisper:' prefix."""
    prompt = _capture_prompt(monkeypatch, "[whisper] it is a secret")
    assert prompt == "Say in a soft whisper: it is a secret"
