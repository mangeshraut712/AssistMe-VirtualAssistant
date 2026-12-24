"""Verify error delivery and cleanup when streaming transcription fails."""

from unittest.mock import AsyncMock

import pytest
from fastapi import WebSocketDisconnect

from app.routes.speech import transcribe_stream


def failed_stream() -> AsyncMock:
    """Simulate a failed input stream without contacting a provider."""
    stream = AsyncMock()
    stream.receive.side_effect = OSError("stream unavailable")
    return stream


@pytest.mark.anyio
async def test_transcription_failure_is_reported_and_closed():
    """Keep the public error generic and use the internal error close code."""
    stream = failed_stream()
    await transcribe_stream(stream)
    stream.send_json.assert_awaited_once_with(
        {"success": False, "error": "Transcription failed"}
    )
    stream.close.assert_awaited_once_with(code=1011)


@pytest.mark.anyio
@pytest.mark.parametrize("failure", [WebSocketDisconnect(), OSError(), RuntimeError()])
async def test_transport_failure_while_reporting_is_tolerated(failure):
    """A disconnected client cannot receive the error message."""
    stream = failed_stream()
    stream.send_json.side_effect = failure
    await transcribe_stream(stream)
    stream.close.assert_not_awaited()


@pytest.mark.anyio
async def test_unexpected_cleanup_error_is_visible():
    """Do not suppress a programming error in the close handler."""
    stream = failed_stream()
    stream.close.side_effect = TypeError("unexpected argument")
    with pytest.raises(TypeError, match="unexpected argument"):
        await transcribe_stream(stream)
