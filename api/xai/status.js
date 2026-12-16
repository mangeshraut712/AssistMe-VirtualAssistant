/**
 * xAI Status Check — does not expose secrets.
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

    return new Response(JSON.stringify({
        available: Boolean(process.env.XAI_API_KEY),
        model: 'grok-voice-alpha',
    }), {
        status: 200,
        headers: { ...headers, 'Content-Type': 'application/json' },
    });
}
