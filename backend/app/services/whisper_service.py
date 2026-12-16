"""Whisper speech-to-text service."""

import logging
import os
import tempfile
import threading
from typing import Any, Dict, Optional

try:
    import whisper
except ImportError:
    whisper = None
    logging.getLogger(__name__).warning("openai-whisper not installed. Speech-to-text features will be unavailable.")
from starlette.concurrency import run_in_threadpool

logger = logging.getLogger(__name__)


class WhisperService:
    """Service for speech-to-text using Whisper."""

    def __init__(self, model_size: str = "base"):
        """Initialize Whisper with specified model size.

        Args:
            model_size: tiny, base, small, medium, large
        """
        self.model_size = model_size
        self.model: Any | None = None
        self._load_lock = threading.Lock()
        self._is_loading = False

    def _require_model(self) -> Any:
        """Return the loaded model or fail before a request dereferences None."""
        model = self.model
        if model is None:
            raise RuntimeError("Whisper model is unavailable")
        return model

    def _load_model(self):
        with self._load_lock:
            self._load_model_locked()

    def _load_model_locked(self):
        """Load the model if not already loaded."""
        if self.model:
            return

        if whisper is None:
            raise RuntimeError("openai-whisper library is not installed. Please install it to use speech-to-text.")

        if self._is_loading:
            logger.warning("Whisper model is already loading...")
            return

        try:
            self._is_loading = True
            logger.info(f"Loading Whisper model: {self.model_size}...")
            self.model = whisper.load_model(self.model_size)
            logger.info("Whisper model loaded successfully.")
        except Exception as e:
            logger.error(f"Failed to load Whisper model: {e}")
            raise
        finally:
            self._is_loading = False

    async def transcribe(
        self,
        audio_file: bytes,
        language: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Transcribe audio to text.

        Args:
            audio_file: Audio file bytes
            language: Optional language code (e.g., 'en', 'hi')

        Returns:
            dict with 'text', 'language', 'segments'
        """
        if not self.model:
            await run_in_threadpool(self._load_model)
        model = self._require_model()

        # Save to temp file
        with tempfile.NamedTemporaryFile(delete=False, suffix=".wav") as tmp:
            tmp.write(audio_file)
            tmp_path = tmp.name

        try:
            # Run blocking transcribe in threadpool
            def _do_transcribe():
                return model.transcribe(
                    tmp_path,
                    language=language,
                    task="transcribe",
                    fp16=False,  # Disable FP16 on CPU to avoid warnings/errors
                )

            result = await run_in_threadpool(_do_transcribe)

            return {
                "text": result["text"].strip(),
                "language": result["language"],
                "segments": result["segments"],
            }
        except Exception as e:
            logger.error(f"Transcription error: {e}")
            raise
        finally:
            # Cleanup
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)

    async def detect_language(self, audio_file: bytes) -> str:
        """Detect language from audio.

        Args:
            audio_file: Audio file bytes

        Returns:
            Language code (e.g., 'en', 'hi')
        """
        if not self.model:
            await run_in_threadpool(self._load_model)
        self._require_model()

        with tempfile.NamedTemporaryFile(delete=False, suffix=".wav") as tmp:
            tmp.write(audio_file)
            tmp_path = tmp.name

        try:
            return await run_in_threadpool(self._detect_language_file, tmp_path)
        except Exception as e:
            logger.error(f"Language detection error: {e}")
            raise
        finally:
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)

    def _log_mel_spectrogram(self, audio: Any) -> Any:
        """Build a log-mel spectrogram with the loaded model's mel bin count.

        openai-whisper 20240930+ uses 128 mel bins for large-v3 and turbo.
        The historical default of 80 only matches the smaller models, so
        language detection must follow model.dims.n_mels.
        """
        if whisper is None:
            raise RuntimeError(
                "openai-whisper library is not installed. Please install it to use speech-to-text."
            )

        n_mels = 80
        model = self._require_model()
        dims = getattr(model, "dims", None)
        model_mels = getattr(dims, "n_mels", None)
        if model_mels in (80, 128):
            n_mels = model_mels

        mel = whisper.log_mel_spectrogram(audio, n_mels=n_mels)
        device = getattr(model, "device", "cpu")
        return mel.to(device)

    def _detect_language_file(self, tmp_path: str) -> str:
        """Detect the spoken language of an audio file already on disk."""
        audio = whisper.load_audio(tmp_path)
        audio = whisper.pad_or_trim(audio)
        mel = self._log_mel_spectrogram(audio)
        _, probs = self._require_model().detect_language(mel)
        return max(probs, key=probs.get)


# Global instance
# We don't initialize it here to avoid loading model on import
whisper_service = WhisperService(model_size=os.getenv("WHISPER_MODEL_SIZE", "base"))
