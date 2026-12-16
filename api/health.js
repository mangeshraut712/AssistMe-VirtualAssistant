/**
 * Health Check API Edge Function
 */

import { getTrustedOrigin, corsHeaders } from './_lib/security.js';

export const config = {
    runtime: 'edge',
};

export default async function handler(req) {
    const allowedOrigin = getTrustedOrigin(req);
    const headers = {
        ...corsHeaders(allowedOrigin, 'GET, OPTIONS'),
        'Content-Type': 'application/json',
    };

    if (req.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers });
    }

    if (req.method !== 'GET') {
        return new Response(JSON.stringify({ error: 'Method not allowed' }), {
            status: 405,
            headers,
        });
    }

    const openRouterKey = process.env.OPENROUTER_API_KEY;
    const aiGatewayKey = process.env.AI_GATEWAY_API_KEY;
    const isApiKeyConfigured = Boolean(
        (openRouterKey && openRouterKey.trim().length > 0) ||
        (aiGatewayKey && aiGatewayKey.trim().length > 0),
    );

    const healthStatus = {
        status: isApiKeyConfigured ? 'healthy' : 'degraded',
        service: 'assistme-api',
        version: 'v1',
        timestamp: new Date().toISOString(),
        components: {
            edge_runtime: { status: 'available' },
            chat_client: {
                status: isApiKeyConfigured ? 'available' : 'unavailable',
                api_key_configured: isApiKeyConfigured,
            },
        },
    };

    return new Response(JSON.stringify(healthStatus), {
        status: isApiKeyConfigured ? 200 : 503,
        headers,
    });
}
