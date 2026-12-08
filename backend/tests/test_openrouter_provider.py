"""Provider response-contract regressions that do not make network requests."""
# pylint: disable=protected-access,unused-argument,too-few-public-methods

import anyio
import httpx

from app.providers.base import (
    BaseProvider,
    ChatCompletion,
    FinishReason,
    StreamChunk,
)
from app.providers.openrouter import OpenRouterProvider
from tests.support import expect


class _ProviderWithSeparateStreamMethod(BaseProvider[object]):
    """Minimal provider used to exercise BaseProvider.complete locally."""

    async def chat_completion(self, messages, model=None, temperature=0.7, max_tokens=4096, **kwargs):
        return ChatCompletion(id="local", model=model or "local", choices=[])

    async def chat_completion_stream(
        self, messages, model=None, temperature=0.7, max_tokens=4096, **kwargs
    ):
        async def chunks():
            yield StreamChunk(id="local-1", delta="hello", model=model or "local")

        return chunks()

    async def list_models(self):
        return []

    def is_available(self):
        return True


def test_complete_awaits_the_explicit_stream_method():
    """The unified helper returns an async iterator, not an un-awaited coroutine."""

    async def scenario():
        result = await _ProviderWithSeparateStreamMethod().complete(
            [{"role": "user", "content": "hello"}], stream=True
        )
        return [chunk.delta async for chunk in result]

    expect(anyio.run(scenario) == ["hello"], "complete should expose stream chunks directly")


def test_openrouter_accepts_an_omitted_model_without_a_network_request(monkeypatch):
    """Normal chat callers may omit a model and should use the free fallback list."""
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    provider = OpenRouterProvider()
    captured = {}

    async def fake_unary_response(url, payload):
        captured["url"] = url
        captured["payload"] = payload
        return {"response": "local", "tokens": 1, "model": payload["model"]}

    monkeypatch.setattr(provider, "_unary_response", fake_unary_response)

    result = anyio.run(
        provider.chat_completion,
        [{"role": "user", "content": "hello"}],
        None,
    )

    expect(result["response"] == "local", "the synthetic provider result should be returned")
    expect(
        captured["payload"]["model"] == "openrouter/free",
        "an omitted model should select the free default before request dispatch",
    )


def test_openrouter_stream_fallbacks_stay_free(monkeypatch):
    """Streaming must follow the same free-first fallback policy as unary chat."""
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    monkeypatch.delenv("OPENROUTER_ALLOW_PAID_FALLBACK", raising=False)
    provider = OpenRouterProvider()
    captured = {}

    async def fake_stream(url, payload, models_to_try):
        captured["payload"] = dict(payload)
        captured["models"] = list(models_to_try)
        yield {"content": "ok"}

    monkeypatch.setattr(provider, "_stream_with_fallback", fake_stream)

    async def scenario():
        stream = await provider.chat_completion_stream([{"role": "user", "content": "hello"}], None)
        return [chunk async for chunk in stream]

    anyio.run(scenario)

    expect(captured["models"] == provider._models_to_try(None), "stream should reuse the unary fallback list")
    expect(
        all(m == "openrouter/free" or m.endswith(":free") for m in captured["models"]),
        f"stream fallbacks must be free models only, got {captured['models']}",
    )
    expect(captured["payload"]["model"] == "openrouter/free", "an omitted model should start with the free default")


def test_stream_ignores_a_trailing_usage_chunk_with_empty_choices(monkeypatch):
    """A final `choices: []` usage chunk must not turn a finished answer into an error."""
    lines = [
        'data: {"choices": [{"delta": {"content": "hi"}}]}',
        'data: {"choices": [], "usage": {"total_tokens": 3}}',
        "data: [DONE]",
    ]

    class FakeResponse:
        """Streaming 200 response that replays the SSE lines."""

        status_code = 200

        async def aiter_lines(self):
            """Yield the prepared SSE lines."""
            for line in lines:
                yield line

    class FakeStream:
        """Async context manager returned by FakeClient.stream."""

        async def __aenter__(self):
            return FakeResponse()

        async def __aexit__(self, *exc):
            return False

    class FakeClient:
        """httpx.AsyncClient stand-in that only supports stream()."""

        async def __aenter__(self):
            return self

        async def __aexit__(self, *exc):
            return False

        def stream(self, *args, **kwargs):
            """Return the canned stream."""
            return FakeStream()

    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    monkeypatch.setattr(httpx, "AsyncClient", lambda *a, **k: FakeClient())
    provider = OpenRouterProvider()

    async def scenario():
        return [c async for c in provider._stream_response("http://x", {"model": "m"})]

    expect(anyio.run(scenario) == [{"content": "hi"}], "usage-only chunk is skipped")


def test_stream_error_is_not_followed_by_a_stop_chunk(monkeypatch):
    """An error from the fallback stream ends the stream with ERROR, not ERROR then STOP."""
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    provider = OpenRouterProvider()

    async def failing(_url, _payload, _models):
        yield {"error": "all models failed"}

    monkeypatch.setattr(provider, "_stream_with_fallback", failing)

    async def scenario():
        stream = await provider.chat_completion_stream([{"role": "user", "content": "hi"}])
        return [c.finish_reason async for c in stream]

    reasons = anyio.run(scenario)
    expect(reasons == [FinishReason.ERROR], f"got {reasons}")
