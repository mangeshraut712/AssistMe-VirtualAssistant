/**
 * Vercel Edge Function: Gemini API Key
 *
 * Serves GOOGLE_API_KEY only to trusted app origins for Live API WebSockets.
 * Prefer a server-side WebSocket proxy for stronger isolation when possible.
 *
 * Endpoint: GET /api/gemini/key
 */

import { guardSensitiveRequest } from '../_lib/security.js';

export const config = {
    runtime: 'edge',
};

export default async function handler(req) {
    const guard = guardSensitiveRequest(req, { rateLimitMax: 20 });
    if (guard.blocked) return guard.response;

    const apiKey = process.env.GOOGLE_API_KEY;

    if (!apiKey) {
        return new Response(JSON.stringify({
            error: 'Gemini API key not configured',
            message: 'Please add GOOGLE_API_KEY to your Vercel Environment Variables.',
            docs: 'https://vercel.com/docs/environment-variables',
        }), {
            status: 503,
            headers: { ...guard.headers, 'Content-Type': 'application/json' },
        });
    }

    return new Response(JSON.stringify({
        apiKey,
        model: 'models/gemini-2.5-flash-native-audio-dialog',
        modelName: 'gemini-2.5-flash-native-audio-dialog',
        endpoint: 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent',
        features: {
            liveAPI: true,
            nativeAudio: true,
            bidirectional: true,
        },
    }), {
        status: 200,
        headers: { ...guard.headers, 'Content-Type': 'application/json' },
    });
}
