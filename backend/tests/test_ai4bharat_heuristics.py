"""Script detection and the offline phrase table of the AI4Bharat client."""
# pylint: disable=protected-access

import anyio
import pytest

from app.ai4bharat import ai4bharat_client


def _detect(text: str) -> str:
    result = anyio.run(ai4bharat_client.detect_language, text)
    return result["detected_language"]


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("आप कैसे हैं।", "hi"),
        ("আমি ভালো আছি।", "bn"),
        ("ମୁଁ ଭଲ ଅଛି।", "or"),
        ("ਮੈਂ ਠੀਕ ਹਾਂ।", "pa"),
        ("હું સારો છું।", "gu"),
    ],
)
def test_sentence_ending_danda_does_not_force_hindi(text, expected):
    """A danda must not outweigh the real script of the sentence."""
    assert _detect(text) == expected


def test_good_evening_maps_to_a_real_hindi_greeting_both_ways():
    """The offline table uses a real Hindi greeting in both directions."""
    forward = ai4bharat_client._get_translation_mappings("en", "hi")
    backward = ai4bharat_client._get_translation_mappings("hi", "en")
    assert forward["good evening"] == "शुभ संध्या"
    assert backward["शुभ संध्या"] == "good evening"
