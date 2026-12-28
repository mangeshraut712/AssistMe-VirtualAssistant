"""Save uploads inside a fixed directory and reject unsafe files."""

import re
import uuid
from pathlib import Path

import aiofiles
from fastapi import UploadFile

UPLOAD_DIR = Path("uploads")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_AUDIO_BYTES = 25 * 1024 * 1024

ALLOWED_EXTENSIONS = {
    ".txt",
    ".md",
    ".pdf",
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
    ".gif",
    ".doc",
    ".docx",
    ".wav",
    ".mp3",
    ".m4a",
    ".webm",
    ".mp4",
    ".mov",
    ".json",
    ".csv",
    ".xml",
}

_MIME_PATTERN = re.compile(r"^[a-z0-9][a-z0-9!#$&^_.+-]{0,126}/[a-z0-9][a-z0-9!#$&^_.+-]{0,126}$")


class UploadRejected(ValueError):
    """The upload failed a safety check and should be a 400 response."""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


def upload_client_detail(code: str) -> str:
    """Map a rejection code to a fixed message with no exception text."""
    if code == "type":
        return "Unsupported file type"
    if code == "empty":
        return "Empty file"
    if code == "size":
        return "File exceeds the upload size limit"
    return "Upload rejected"


def safe_upload_name(filename: str | None) -> str:
    """Drop directory components and control characters so a client filename cannot leave the upload dir."""
    raw = (filename or "upload").replace("\\", "/").split("/")[-1]
    raw = re.sub(r"[\x00-\x1f\x7f]", "", raw).strip()
    if raw in {"", ".", ".."}:
        return "upload"
    return raw[:255]


def safe_mime(content_type: str | None, fallback: str | None = "application/octet-stream") -> str:
    """Keep only a single type/subtype so a content type cannot break a data URL."""
    fallback_safe = fallback or "application/octet-stream"
    raw = (content_type or fallback_safe).split(";")[0].strip().lower()
    if _MIME_PATTERN.fullmatch(raw):
        return raw
    return fallback_safe


async def read_limited(file: UploadFile, limit: int = MAX_UPLOAD_BYTES) -> bytes:
    """Read an upload, refusing empty files and files over the byte limit."""
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(1024 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > limit:
            raise UploadRejected("size")
        chunks.append(chunk)
    if total == 0:
        raise UploadRejected("empty")
    return b"".join(chunks)


def public_file_record(record: dict | None) -> dict:
    """Remove the server path before a file record is returned to a client."""
    if not record:
        return {}
    return {key: record[key] for key in ("id", "filename", "content_type", "size", "extracted_text") if key in record}


class ExtractionFailure(str):
    """A diagnostic for upload previews, never document content for analysis."""


class FileService:
    async def save_file(self, file: UploadFile) -> dict:
        """Save an uploaded file and return its metadata."""
        original_name = safe_upload_name(file.filename)
        file_ext = Path(original_name).suffix.lower()
        if file_ext not in ALLOWED_EXTENSIONS:
            raise UploadRejected("type")

        file_id = str(uuid.uuid4())
        filename = f"{file_id}{file_ext}"
        file_path = UPLOAD_DIR / filename

        size = 0
        try:
            async with aiofiles.open(file_path, "wb") as out_file:
                while True:
                    chunk = await file.read(1024 * 1024)
                    if not chunk:
                        break
                    size += len(chunk)
                    if size > MAX_UPLOAD_BYTES:
                        raise UploadRejected("size")
                    await out_file.write(chunk)
                if not size:
                    raise UploadRejected("empty")
        except BaseException:
            file_path.unlink(missing_ok=True)
            raise

        return {
            "id": file_id,
            "filename": original_name,
            "path": str(file_path),
            "content_type": safe_mime(file.content_type, "application/octet-stream"),
            "size": size,
        }

    async def extract_text(self, file_path: str, content_type: str) -> str:
        """Extract text from a file based on its type."""
        path = Path(file_path)
        if not path.exists():
            raise FileNotFoundError(f"File not found: {file_path}")

        media_type = safe_mime(content_type, "")
        if media_type == "application/pdf":
            return self._extract_pdf(path)
        if media_type.startswith("text/") or media_type in {
            "application/csv",
            "application/json",
            "application/xml",
        }:
            return await self._read_text(path)
        return ExtractionFailure("Text extraction not supported for this file type.")

    def _extract_pdf(self, path: Path) -> str:
        try:
            import pypdf
            reader = pypdf.PdfReader(path)
            text = ""
            for page in reader.pages:
                text += page.extract_text() + "\n"
            return text
        except ImportError:
            return ExtractionFailure("pypdf not installed. Cannot extract PDF text.")
        except Exception:
            return ExtractionFailure("Error extracting PDF.")

    async def _read_text(self, path: Path) -> str:
        async with aiofiles.open(path, 'r', encoding='utf-8', errors='ignore') as f:
            return await f.read()


file_service = FileService()
