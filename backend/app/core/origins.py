"""Use the application's shared origin allowlist for same-site browser requests."""

from typing import Optional
from urllib.parse import urlparse

from ..origins import normalise_origin, origin_is_allowed


def is_trusted_origin(origin: Optional[str]) -> bool:
    return bool(origin and origin_is_allowed(origin))


def extract_request_origin(request) -> Optional[str]:
    if "origin" in request.headers:
        return request.headers["origin"]
    referer = request.headers.get("referer")
    if not referer:
        return None
    try:
        parsed = urlparse(referer)
        return normalise_origin(f"{parsed.scheme}://{parsed.netloc}")
    except Exception:
        return None


def require_trusted_origin(request) -> str:
    from fastapi import HTTPException

    origin = extract_request_origin(request)
    if not origin or not is_trusted_origin(origin):
        raise HTTPException(status_code=403, detail="Request origin is not allowed")
    return origin
