"""
Gemini Live API Routes 2.0

Provides secure access to Gemini API for frontend WebSocket connections.
Includes status checking and configuration endpoints.

Endpoints:
- GET /api/gemini/key - Get API key for WebSocket connection
- GET /api/gemini/status - Check if Gemini Live is available
- GET /api/gemini/config - Get recommended configuration
"""

import os
import time
from collections import defaultdict
from threading import Lock

from fastapi import APIRouter, HTTPException, Request

from ..core.origins import require_trusted_origin

router = APIRouter(prefix="/api/gemini", tags=["gemini"])


# Available Gemini voices for Live API
GEMINI_VOICES = {
    "neutral": ["Puck", "Zephyr", "Aoede"],
    "warm": ["Kore", "Leda", "Autonoe"],
    "authoritative": ["Charon", "Fenrir", "Orus"],
    "playful": ["Io", "Echo", "Calliope"],
    "emotional": ["Erato", "Melpomene", "Thalia"],
}

# Recommended model for Live API - December 2025 Preview (tested and working)
# This model works on v1beta Live API with Audio response modality
LIVE_MODEL = "models/gemini-2.5-flash-native-audio-preview-12-2025"


_RATE_WINDOW_S = 60
_RATE_MAX = 20
_rate_hits: dict[str, list[float]] = defaultdict(list)
_rate_lock = Lock()


def _client_id(request: Request) -> str:
    return getattr(request.state, "client_id", None) or (
        request.client.host if request.client else "unknown"
    )


def _check_rate_limit(client_id: str) -> bool:
    now = time.monotonic()
    with _rate_lock:
        hits = [t for t in _rate_hits[client_id] if now - t < _RATE_WINDOW_S]
        if len(hits) >= _RATE_MAX:
            _rate_hits[client_id] = hits
            return False
        hits.append(now)
        _rate_hits[client_id] = hits
        return True


@router.get("/key")
async def get_gemini_key(request: Request):
    """Get Gemini API key for Live API WebSocket connection.

    Restricted to trusted Origins. Prefer a server-side WebSocket proxy in production.
    """
    require_trusted_origin(request)

    if not _check_rate_limit(f"gemini-key:{_client_id(request)}"):
        raise HTTPException(status_code=429, detail="Too many key requests")

    api_key = os.getenv("GOOGLE_API_KEY")

    if not api_key:
        raise HTTPException(
            status_code=503,
            detail="Gemini API key not configured. Add GOOGLE_API_KEY to environment.",
        )

    return {"apiKey": api_key}


@router.get("/status")
async def gemini_status():
    """Check if Gemini Live API is available and configured.

    Returns:
        JSON with availability status and feature list
    """
    api_key = os.getenv("GOOGLE_API_KEY")

    return {
        "available": bool(api_key),
        "model": LIVE_MODEL,
        "endpoint": "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent",
        "features": [
            "Real-time bidirectional audio",
            "Text generation",
            "Multi-turn conversation",
            "Voice activity detection",
            "Barge-in (interruption) support",
            "30 neural voices",
        ],
        "requirements": {
            "GOOGLE_API_KEY": "configured" if api_key else "missing",
        }}


@router.get("/config")
async def get_gemini_config(voice: str | None = None):
    """Get recommended Gemini Live configuration.

    Returns configuration suitable for voice conversations.
    """
    selected_voice = "Puck"
    if voice:
        voice_clean = voice.strip()
        all_voices = {v.lower(): v for voices in GEMINI_VOICES.values() for v in voices}
        if voice_clean.lower() in all_voices:
            selected_voice = all_voices[voice_clean.lower()]

    return {
        "model": LIVE_MODEL,
        "generationConfig": {
            "responseModalities": ["AUDIO", "TEXT"],
            "maxOutputTokens": 200,
            "temperature": 0.8,
        },
        "speechConfig": {
            "voiceConfig": {
                "prebuiltVoiceConfig": {
                    "voiceName": selected_voice
                }
            }
        },
        "inputAudio": {
            "sampleRate": 16000,
            "channels": 1,
            "format": "pcm16",
        },
        "outputAudio": {
            "sampleRate": 24000,
            "channels": 1,
            "format": "pcm16",
        },
    }


@router.get("/voices")
async def list_gemini_voices():
    """List available Gemini Live voices organized by style.

    Returns:
        JSON with voices grouped by category
    """
    return {
        "success": True,
        "voices": GEMINI_VOICES,
        "default": "Puck",
        "recommended_for": {
            "assistant": "Puck",
            "professional": "Charon",
            "empathetic": "Kore",
            "energetic": "Io",
        }
    }
