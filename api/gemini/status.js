/**
 * Gemini Status Check — does not expose secrets.
 */

import { getTrustedOrigin, corsHeaders } from '../_lib/security.js';

export const config = {
    runtime: 'edge',
};

export default async function handler(req) {
    const allowedOrigin = getTrustedOrigin(req);
    const headers = corsHeaders(allowedOrigin, 'GET, OPTIONS');

    if (req.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers });
    }

    if (req.method !== 'GET') {
        return new Response(JSON.stringify({ error: 'Method not allowed' }), {
            status: 405,
            headers: { ...headers, 'Content-Type': 'application/json' },
        });
    }

    const available = Boolean(process.env.GOOGLE_API_KEY);

    return new Response(JSON.stringify({
        available,
        model: 'gemini-2.5-flash-native-audio-dialog',
        features: {
            liveAPI: true,
            nativeAudio: true,
            bidirectional: true,
        },
    }), {
        status: 200,
        headers: { ...headers, 'Content-Type': 'application/json' },
    });
}
