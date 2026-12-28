"""Keep document coverage tied to the actual prompt, including Unicode."""

from importlib import import_module
from unittest.mock import AsyncMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.routes import multimodal


@pytest.mark.parametrize("size", [29999, 30000, 30001])
def test_document_coverage(monkeypatch, tmp_path, size):
    """Compare reported coverage with the Unicode text actually sent to the mock."""
    text = "📄" * (size - 1) + "Z"
    service = import_module("app.services.file_service")
    monkeypatch.setattr(service, "UPLOAD_DIR", tmp_path)
    provider = AsyncMock()
    provider.chat_completion.return_value = {"response": "Summary"}
    monkeypatch.setattr(multimodal, "get_provider", lambda: provider)
    app = FastAPI()
    app.include_router(multimodal.router)
    response = TestClient(app).post(
        "/api/documents/extract",
        files={"file": ("notes.txt", text.encode(), "text/plain")},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["text"] == text
    assert data["description"] == "Summary"
    provider.chat_completion.assert_awaited_once()
    message = provider.chat_completion.call_args.kwargs["messages"][-1]["content"]
    sent = message.split("Document Content:\n", 1)[1]
    assert sent == text[:30000]
    assert data["coverage"] == {"included": len(sent), "total": size}
