"""The translation call must ask for the target language, not English."""
# pylint: disable=protected-access

import anyio

from app.ai4bharat import ai4bharat_client
from app.services.indic_llm import IndicLLMService, indic_llm_service


class _FakeProvider:
    def __init__(self, reply="नमस्ते"):
        self.calls = []
        self.reply = reply

    async def chat_completion(self, **kwargs):
        self.calls.append(kwargs)
        return {"response": self.reply}


def _service(provider):
    service = IndicLLMService.__new__(IndicLLMService)
    service.provider = provider
    return service


def test_translation_asks_for_the_target_language(monkeypatch):
    provider = _FakeProvider()
    monkeypatch.setattr(indic_llm_service, "provider", provider)

    result = anyio.run(ai4bharat_client.translate, "hello friend", "en", "hi")

    assert result["success"] is True
    assert result["translated_text"] == "नमस्ते"
    sent = provider.calls[0]["messages"]
    system = [m["content"] for m in sent if m["role"] == "system"]
    assert system == ["You are a helpful assistant. Please answer in Hindi language."]
    assert "en language" not in " ".join(system)


def test_no_language_means_no_system_prompt():
    provider = _FakeProvider()
    service = _service(provider)
    anyio.run(lambda: service.generate_response([{"role": "user", "content": "hi"}], None))
    assert [m["role"] for m in provider.calls[0]["messages"]] == ["user"]


def test_existing_system_prompt_is_kept_and_history_is_not_mutated():
    provider = _FakeProvider()
    service = _service(provider)
    history = [{"role": "user", "content": "hi"}]

    anyio.run(lambda: service.generate_response(history, "Tamil"))
    anyio.run(lambda: service.generate_response(history, "Tamil"))

    assert history == [{"role": "user", "content": "hi"}]
    for call in provider.calls:
        assert [m["role"] for m in call["messages"]] == ["system", "user"]

    custom = [{"role": "system", "content": "Be brief."}, {"role": "user", "content": "hi"}]
    anyio.run(lambda: service.generate_response(custom, "Tamil"))
    assert provider.calls[-1]["messages"] == custom
