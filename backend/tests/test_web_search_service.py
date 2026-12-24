"""Check search provider limits, result handling and streaming responses."""

from types import SimpleNamespace

import pytest
from app.services.web_search_service import WebSearchService, SearchResult


@pytest.mark.anyio
async def test_search_web_empty_query_returns_empty_list():
    service = WebSearchService()
    assert await service.search_web("") == []
    assert await service.search_web("   \n\t ") == []
    assert await service.search_web(None) == []


@pytest.mark.anyio
@pytest.mark.parametrize("use_tavily", [False, True])
async def test_search_web_clamps_max_results(monkeypatch, use_tavily):
    """Apply identical bounds before either search provider runs."""
    service = WebSearchService()
    captured = {}

    async def mock_search(query, max_results, *_args):
        captured["query"] = query
        captured["max_results"] = max_results
        return []

    monkeypatch.setattr(service, "_search_duckduckgo", mock_search)
    monkeypatch.setattr(service, "_search_tavily", mock_search)
    service.use_tavily = use_tavily

    for limit, expected in [(0, 1), (None, 5), ("bad", 5)]:
        await service.search_web("quantum computing", max_results=limit)
        assert captured["max_results"] == expected

    # Negative clamped to 1
    await service.search_web("quantum computing", max_results=-10)
    assert captured["max_results"] == 1

    # Over 50 clamped to 50
    await service.search_web("quantum computing", max_results=100)
    assert captured["max_results"] == 50

    # Normal value preserved
    await service.search_web("  quantum computing  ", max_results=7)
    assert captured["query"] == "quantum computing"
    assert captured["max_results"] == 7


@pytest.mark.anyio
async def test_stream_answer_empty_query_yields_message():
    service = WebSearchService()
    chunks = []
    async for chunk in service.stream_answer(""):
        chunks.append(chunk)
    assert "".join(chunks) == "Please provide a search query."


@pytest.mark.anyio
async def test_stream_answer_yields_from_stream_generator(monkeypatch):
    service = WebSearchService()

    class MockProvider:
        async def chat_completion_stream(self, **kwargs):
            async def gen():
                yield SimpleNamespace(delta="Quantum ")
                yield {"delta": {"content": "mechanics "}}
                yield {"delta": "explains "}
                yield "physics."
            return gen()

    import app.providers
    monkeypatch.setattr(app.providers, "get_provider", lambda: MockProvider())

    dummy_context: list[SearchResult] = [
        {"title": "Intro", "url": "https://example.com/qm", "content": "Physics overview", "score": 0.9}
    ]

    collected = []
    async for chunk in service.stream_answer("Quantum Mechanics", context_results=dummy_context):
        collected.append(chunk)

    assert "".join(collected) == "Quantum mechanics explains physics."


def test_fallback_format_answer():
    service = WebSearchService()
    assert service._fallback_format_answer([]) == "No results found."

    results: list[SearchResult] = [
        {"title": "Title 1", "url": "https://example.com/1", "content": "Content 1", "score": 0.8},
        {"title": "AI Summary", "url": "", "content": "Skip AI Summary", "score": 1.0},
    ]
    formatted = service._fallback_format_answer(results)
    assert "Title 1" in formatted
    assert "https://example.com/1" in formatted
    assert "Content 1" in formatted
    assert "Skip AI Summary" not in formatted


def test_fallback_results():
    service = WebSearchService()
    fb = service._fallback_results("Artificial Intelligence")
    assert len(fb) == 1
    assert fb[0]["title"] == "Search Unavailable"
    assert fb[0]["unavailable"] is True
    assert not fb[0]["url"]
    assert "Artificial Intelligence" in fb[0]["content"]


@pytest.mark.anyio
async def test_reference_numbers_follow_source_numbers_when_a_result_has_no_url(monkeypatch):
    """A result without a URL must not shift the numbers of the references after it."""
    service = WebSearchService()
    captured = {}

    class MockProvider:
        async def chat_completion_stream(self, **kwargs):
            captured["messages"] = kwargs["messages"]

            async def gen():
                yield {"delta": "ok"}

            return gen()

    import app.providers

    monkeypatch.setattr(app.providers, "get_provider", lambda: MockProvider())

    context: list[SearchResult] = [
        {"title": "AI Summary", "url": "", "content": "summary", "score": 1.0},
        {"title": "A", "url": "https://a.example", "content": "a", "score": 0.9},
        {"title": "B", "url": "https://b.example", "content": "b", "score": 0.8},
    ]
    async for _ in service.stream_answer("topic", context_results=context):
        pass

    prompt = captured["messages"][1]["content"]
    assert "[Source 2] A" in prompt
    assert "2. https://a.example" in prompt
    assert "3. https://b.example" in prompt
    assert "1. https://a.example" not in prompt
