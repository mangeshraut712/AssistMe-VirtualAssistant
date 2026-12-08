"""Language detection through the AI4Bharat HTTP endpoint."""

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Hello world।", "en"),
        ("Hello world॥", "en"),
        ("Hello नमस्ते।", "code_mix"),
        ("আমি ভালো আছি॥", "bn"),
    ],
)
def test_danda_is_not_evidence_of_code_mixing(text: str, expected: str):
    """Detect scripts in the text while treating danda as punctuation."""
    response = TestClient(app).post(
        "/api/ai4bharat/detect-language", json={"text": text}
    )

    assert response.status_code == 200
    assert response.json()["success"] is True
    assert response.json()["detected_language"] == expected
