/**
 * Shared origin validation and rate limiting for Edge API routes.
 */

import { resolveAllowedOrigin } from '../cors.js';

const RATE_LIMIT_WINDOW_MS = 60_000;
const _rateLimitState = new Map();

/** Prefer Origin; fall back to Referer only for same-site navigations. */
export function getTrustedOrigin(req, { allowReferer = true } = {}) {
    const fromOrigin = resolveAllowedOrigin(req.headers.get('origin'));
    if (req.headers.has('origin')) return fromOrigin;

    if (!allowReferer) return null;

    const referer = req.headers.get('referer');
    if (referer) {
        try {
            return resolveAllowedOrigin(new URL(referer).origin);
        } catch {
            return null;
        }
    }
    return null;
}

export function corsHeaders(allowedOrigin, methods = 'GET, POST, OPTIONS') {
    return {
        Vary: 'Origin',
        ...(allowedOrigin ? { 'Access-Control-Allow-Origin': allowedOrigin } : {}),
        'Access-Control-Allow-Methods': methods,
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-App-Token',
        'Cache-Control': 'no-store, max-age=0',
    };
}

export function getClientIp(headers) {
    const forwarded = headers.get('x-forwarded-for');
    if (forwarded) {
        const parts = forwarded.split(',').map((part) => part.trim()).filter(Boolean);
        if (parts.length > 0) {
            return parts[parts.length - 1];
        }
    }
    const realIp = headers.get('x-real-ip');
    if (realIp) return realIp.trim();
    return 'unknown';
}

export function checkRateLimit(ip, { max = 30, windowMs = RATE_LIMIT_WINDOW_MS } = {}) {
    const now = Date.now();
    const key = ip || 'unknown';
    if (_rateLimitState.size > 1000) {
        for (const [id, record] of _rateLimitState) {
            if (record.resetAt <= now) _rateLimitState.delete(id);
        }
    }
    const entry = _rateLimitState.get(key);
    if (!entry || entry.resetAt <= now) {
        const next = { count: 1, resetAt: now + windowMs };
        _rateLimitState.set(key, next);
        return { allowed: true, remaining: max - 1, resetAt: next.resetAt };
    }
    if (entry.count >= max) {
        return { allowed: false, remaining: 0, resetAt: entry.resetAt };
    }
    entry.count += 1;
    _rateLimitState.set(key, entry);
    return { allowed: true, remaining: Math.max(0, max - entry.count), resetAt: entry.resetAt };
}

function jsonError(status, headers, error, message) {
    return new Response(JSON.stringify({ error, message }), {
        status,
        headers: { ...headers, 'Content-Type': 'application/json' },
    });
}

/**
 * Optional shared app token (set APP_ACCESS_TOKEN in env).
 * When configured, requests must send matching X-App-Token or Authorization Bearer.
 */
export function checkAppToken(req) {
    const expected = (process.env.APP_ACCESS_TOKEN || '').trim();
    if (!expected) return true;
    const headerToken = (req.headers.get('x-app-token') || '').trim();
    const auth = req.headers.get('authorization') || '';
    const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    return headerToken === expected || bearer === expected;
}

/**
 * Guard for sensitive key endpoints. Requires a trusted Origin or same-site Referer and a rate limit.
 */
export function guardSensitiveRequest(req, { rateLimitMax = 10 } = {}) {
    // Allow Referer fallback so same-origin browser GETs still work when Origin is omitted.
    const allowedOrigin = getTrustedOrigin(req, { allowReferer: true });
    const headers = corsHeaders(allowedOrigin, 'GET, OPTIONS');

    if (req.method === 'OPTIONS') {
        return { blocked: true, response: new Response(null, { status: allowedOrigin ? 204 : 403, headers }) };
    }

    if (req.method !== 'GET') {
        return {
            blocked: true,
            response: jsonError(405, headers, 'Method not allowed', 'Use GET'),
        };
    }

    if (!allowedOrigin) {
        return {
            blocked: true,
            response: jsonError(403, headers, 'Forbidden', 'Trusted Origin header required.'),
        };
    }

    if (!checkAppToken(req)) {
        return {
            blocked: true,
            response: jsonError(401, headers, 'Unauthorized', 'Valid app token required.'),
        };
    }

    const ip = getClientIp(req.headers);
    const limit = checkRateLimit(`key:${ip}`, { max: rateLimitMax });
    if (!limit.allowed) {
        return {
            blocked: true,
            response: new Response(JSON.stringify({
                error: 'Rate limit exceeded',
                message: 'Too many key requests. Try again shortly.',
            }), {
                status: 429,
                headers: {
                    ...headers,
                    'Content-Type': 'application/json',
                    'Retry-After': String(Math.ceil((limit.resetAt - Date.now()) / 1000)),
                },
            }),
        };
    }

    return { blocked: false, allowedOrigin, headers };
}

/**
 * Guard for cost-bearing POST APIs (chat, tts, images).
 */
export function guardApiRequest(req, {
    methods = ['POST'],
    rateLimitMax = 30,
    rateLimitKey = 'api',
    allowReferer = true,
} = {}) {
    const allowedOrigin = getTrustedOrigin(req, { allowReferer });
    const headers = corsHeaders(allowedOrigin, `${methods.join(', ')}, OPTIONS`);

    if (req.method === 'OPTIONS') {
        return { blocked: true, response: new Response(null, { status: allowedOrigin ? 204 : 403, headers }) };
    }

    if (!methods.includes(req.method)) {
        return {
            blocked: true,
            response: jsonError(405, headers, 'Method not allowed', `Allowed: ${methods.join(', ')}`),
        };
    }

    if (!allowedOrigin) {
        return {
            blocked: true,
            response: jsonError(403, headers, 'Forbidden', 'Request origin is not allowed.'),
        };
    }

    if (!checkAppToken(req)) {
        return {
            blocked: true,
            response: jsonError(401, headers, 'Unauthorized', 'Valid app token required.'),
        };
    }

    const ip = getClientIp(req.headers);
    const limit = checkRateLimit(`${rateLimitKey}:${ip}`, { max: rateLimitMax });
    if (!limit.allowed) {
        return {
            blocked: true,
            response: new Response(JSON.stringify({
                error: 'Rate limit exceeded',
                message: 'Too many requests. Try again shortly.',
            }), {
                status: 429,
                headers: {
                    ...headers,
                    'Content-Type': 'application/json',
                    'Retry-After': String(Math.ceil((limit.resetAt - Date.now()) / 1000)),
                },
            }),
        };
    }

    return { blocked: false, allowedOrigin, headers, clientIp: ip };
}
