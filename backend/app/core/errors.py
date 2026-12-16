"""Safe client-facing error helpers."""

from __future__ import annotations

import logging
import os

from fastapi import HTTPException

logger = logging.getLogger(__name__)


def public_http_error(
    status_code: int,
    public_detail: str,
    exc: Exception | None = None,
) -> HTTPException:
    """Return an HTTPException without leaking internals to clients."""
    if exc is not None:
        logger.exception("%s: %s", public_detail, exc)
    elif os.getenv("DEBUG", "").lower() in {"1", "true", "yes"}:
        logger.error(public_detail)
    return HTTPException(status_code=status_code, detail=public_detail)
