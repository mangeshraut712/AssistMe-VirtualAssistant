"""Document analysis must never summarize an extraction diagnostic."""

from importlib import import_module
from io import BytesIO
from unittest.mock import AsyncMock, Mock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.routes import multimodal


@pytest.fixture(name="analysis")
def analysis_client(tmp_path, monkeypatch):
    """Provide a local upload client and a mock that records provider access."""
    service = import_module("app.services.file_service")
    monkeypatch.setattr(service, "UPLOAD_DIR", tmp_path)
    provider = AsyncMock()
    provider.chat_completion.return_value = {"response": "Summary"}
    factory = Mock(return_value=provider)
    monkeypatch.setattr(multimodal, "get_provider", factory)
    app = FastAPI()
    app.include_router(multimodal.router)
    return TestClient(app), factory


@pytest.mark.parametrize("name,mime", [
    ("notes.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
    ("notes.doc", "application/msword"),
    ("notes.pdf", "application/pdf"),
])
def test_failure_skips_provider(analysis, name, mime):
    """Reject unreadable documents before requesting a summary."""
    client, factory = analysis
    response = client.post("/api/documents/extract", files={"file": (name, b"No text", mime)})
    factory.assert_not_called()
    assert response.status_code == 422
    assert "text" in response.json()["detail"].lower()


def test_literal_diagnostic_is_valid_document_text(analysis):
    """Treat a diagnostic phrase in a text file as ordinary user content."""
    client, factory = analysis
    text = "Error extracting PDF."
    response = client.post(
        "/api/documents/extract", files={"file": ("notes.txt", text.encode(), "text/plain")}
    )
    assert response.status_code == 200
    sent = factory.return_value.chat_completion.call_args.kwargs["messages"]
    assert sent[-1]["content"].endswith(text)


def test_no_readable_text_never_requests_summary(analysis):
    """Return the empty result without calling the provider for whitespace."""
    client, factory = analysis
    response = client.post(
        "/api/documents/extract", files={"file": ("blank.txt", b" \n\t", "text/plain")}
    )
    factory.assert_not_called()
    assert response.status_code == 200
    assert response.json()["description"] == "No text found."
    assert response.json()["success"] is False


@pytest.mark.parametrize("pages", [1, 3])
def test_blank_pdf_skips_provider(analysis, pages):
    """Keep blank pages out of the summary even in a multi-page PDF."""
    writer = pytest.importorskip("pypdf").PdfWriter()
    for _ in range(pages):
        writer.add_blank_page(width=612, height=792)
    data = BytesIO()
    writer.write(data)
    client, factory = analysis
    response = client.post(
        "/api/documents/extract", files={"file": ("blank.pdf", data.getvalue(), "application/pdf")}
    )
    factory.assert_not_called()
    assert response.status_code == 200
    assert response.json()["success"] is False
    assert response.json()["detail"] == "Could not extract text from this document."
