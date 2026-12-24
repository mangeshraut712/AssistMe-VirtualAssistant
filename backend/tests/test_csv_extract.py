"""Exercise CSV extraction and unsupported binary handling."""

import asyncio

import pytest

from app.services.file_service import FileService


@pytest.mark.parametrize("mime", ["text/csv", "application/csv", "application/csv; charset=utf-8"])
def test_csv_plain_text(tmp_path, mime):
    """Preserve UTF-8 text for each accepted CSV media type."""
    path = tmp_path / "data.csv"
    path.write_text("key,value\nname,café\n", encoding="utf-8")
    result = asyncio.run(FileService().extract_text(str(path), mime))
    assert result == path.read_text(encoding="utf-8")


def test_binary_unsupported(tmp_path):
    """Leave generic binary data unsupported."""
    path = tmp_path / "data.bin"
    path.write_bytes(b"raw")
    result = asyncio.run(FileService().extract_text(str(path), "application/octet-stream"))
    assert result.startswith("Text extraction not supported")
