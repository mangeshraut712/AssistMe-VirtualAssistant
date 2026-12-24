import asyncio

import pytest

from app.services.file_service import FileService


@pytest.mark.parametrize("mime", ["text/csv", "application/csv", "application/csv; charset=utf-8"])
def test_csv_plain_text(tmp_path, mime):
    path = tmp_path / "data.csv"
    path.write_text("key,value\nname,café\n", encoding="utf-8")
    assert asyncio.run(FileService().extract_text(str(path), mime)) == path.read_text(encoding="utf-8")


def test_binary_unsupported(tmp_path):
    path = tmp_path / "data.bin"
    path.write_bytes(b"raw")
    assert asyncio.run(FileService().extract_text(str(path), "application/octet-stream")).startswith("Text extraction not supported")
