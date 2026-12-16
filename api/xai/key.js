/**
 * xAI Grok Voice API Edge Function
 *
 * Serves XAI_API_KEY only to trusted app origins.
 *
 * Endpoint: GET /api/xai/key
 */

import { guardSensitiveRequest } from '../_lib/security.js';

export const config = {
    runtime: 'edge',
};

export default async function handler(req) {
    const guard = guardSensitiveRequest(req, { rateLimitMax: 20 });
    if (guard.blocked) return guard.response;

    const apiKey = process.env.XAI_API_KEY;

    if (!apiKey) {
        return new Response(JSON.stringify({
            error: 'xAI API key not configured',
            message: 'Please add XAI_API_KEY to your Vercel Environment Variables.',
            docs: 'https://docs.x.ai/docs/guides/voice',
        }), {
            status: 503,
            headers: { ...guard.headers, 'Content-Type': 'application/json' },
        });
    }

    return new Response(JSON.stringify({
        apiKey,
        model: 'grok-voice-alpha',
        modelName: 'Grok Voice Agent',
        endpoint: 'wss://api.x.ai/v1/realtime',
        features: {
            realtimeVoice: true,
            lowLatency: true,
            naturalConversation: true,
            multimodal: true,
        },
        docs: 'https://x.ai/news/grok-voice-agent-api',
    }), {
        status: 200,
        headers: { ...guard.headers, 'Content-Type': 'application/json' },
    });
}
