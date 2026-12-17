/**
 * TTS API Edge Function - Gemini Text-to-Speech
 * Endpoint: POST /api/tts
 */

import { guardApiRequest } from './_lib/security.js';

export const config = {
    runtime: 'edge',
};

const TTS_MODELS = {
    native: 'gemini-2.5-flash-native-audio-dialog',
    flash: 'gemini-2.5-flash-preview-tts',
    pro: 'gemini-2.5-pro-preview-tts',
};

const VOICES = {
    Puck: 'Puck',
    Charon: 'Charon',
    Kore: 'Kore',
    Fenrir: 'Fenrir',
    Aoede: 'Aoede',
    Leda: 'Leda',
    Orus: 'Orus',
    Zephyr: 'Zephyr',
};

export const MAX_TTS_CHARS = 4000;

export function ttsPayloadLength(text, style) {
    const trimmedText = typeof text === 'string' ? text.trim() : '';
    const styleText = typeof style === 'string' ? style.trim() : '';
    return trimmedText.length + (styleText ? styleText.length + 20 : 0);
}

async function synthesize(apiKey, { text, voice, model, style }) {
    const selectedModel = TTS_MODELS[model] || TTS_MODELS.flash;
    const selectedVoice = VOICES[voice] || 'Puck';
    let prompt = text;
    if (typeof style === 'string' && style.trim()) prompt = `[Speaking style: ${style.trim()}] ${text}`;

    const ttsResponse = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${selectedModel}:generateContent?key=${apiKey}`,
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: {
                    responseModalities: ['AUDIO'],
                    speechConfig: {
                        voiceConfig: {
                            prebuiltVoiceConfig: { voiceName: selectedVoice },
                        },
                    },
                },
            }),
        },
    );

    return { ttsResponse, selectedModel, selectedVoice };
}

export default async function handler(req) {
    const guard = guardApiRequest(req, {
        methods: ['POST'],
        rateLimitMax: 20,
        rateLimitKey: 'tts',
    });
    if (guard.blocked) return guard.response;
    const corsHeaders = guard.headers;

    const apiKey = process.env.GOOGLE_API_KEY;
    if (!apiKey) {
        return new Response(JSON.stringify({
            success: false,
            error: 'GOOGLE_API_KEY not configured',
            fallback: true,
        }), {
            status: 503,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }

    try {
        const body = await req.json();
        const {
            text,
            voice = 'Puck',
            language = 'en-US',
            model = 'native',
            style = null,
        } = body || {};

        if (typeof text !== 'string' || !text.trim()) {
            return new Response(JSON.stringify({ success: false, error: 'Text is required' }), {
                status: 400,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
        }

        if (ttsPayloadLength(text, style) > MAX_TTS_CHARS) {
            return new Response(JSON.stringify({
                success: false,
                error: `Text exceeds maximum length of ${MAX_TTS_CHARS} characters`,
            }), {
                status: 400,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
        }

        let attemptModel = model;
        let { ttsResponse, selectedModel, selectedVoice } = await synthesize(apiKey, {
            text: String(text).trim(),
            voice,
            model: attemptModel,
            style,
        });

        // Only the flash/pro preview TTS models speak through generateContent. The default
        // "native" audio-dialog model is a Live API model, so a failure on anything other
        // than flash retries once on flash instead of returning 503.
        if (!ttsResponse.ok && selectedModel !== TTS_MODELS.flash) {
            console.error(`[TTS] ${selectedModel} failed, falling back to flash`);
            attemptModel = 'flash';
            ({ ttsResponse, selectedModel, selectedVoice } = await synthesize(apiKey, {
                text: String(text).trim(),
                voice,
                model: attemptModel,
                style,
            }));
        }

        if (!ttsResponse.ok) {
            const errorText = await ttsResponse.text();
            console.error('[TTS] Gemini API error:', ttsResponse.status, errorText.slice(0, 200));
            return new Response(JSON.stringify({
                success: false,
                error: 'TTS upstream request failed',
                fallback: true,
            }), {
                status: 503,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
        }

        const data = await ttsResponse.json();
        const audioData = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        const mimeType = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.mimeType || 'audio/wav';

        if (!audioData) {
            return new Response(JSON.stringify({
                success: false,
                error: 'No audio generated',
                fallback: true,
            }), {
                status: 503,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
        }

        return new Response(JSON.stringify({
            success: true,
            audio: audioData,
            format: mimeType.replace('audio/', ''),
            voice: selectedVoice,
            model: selectedModel,
            language,
        }), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    } catch (e) {
        console.error('[TTS] Error:', e);
        return new Response(JSON.stringify({
            success: false,
            error: 'TTS generation failed',
            fallback: true,
        }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }
}
