/**
 * Image Generation API - Premium & Standard Modes
 */

import { guardApiRequest } from '../_lib/security.js';

export const config = {
    runtime: 'edge',
};

const ALLOWED_IMAGE_MODELS = new Set(['flux', 'flux-realism', 'flux-anime', 'flux-3d', 'turbo']);

export function sanitizeImageModel(model) {
    const name = String(model ?? 'flux').trim().toLowerCase();
    return ALLOWED_IMAGE_MODELS.has(name) ? name : 'flux';
}

export function parseImageDimensions(size, fallback = 1024) {
    const raw = String(size ?? `${fallback}x${fallback}`);
    const [widthText, heightText] = raw.split('x');
    const clamp = (value) => {
        const n = Number.parseInt(value, 10);
        if (!Number.isFinite(n)) return fallback;
        return Math.min(2048, Math.max(64, n));
    };
    return { width: clamp(widthText), height: clamp(heightText) };
}

const MAX_PROMPT_LENGTH = 1000;

export default async function handler(req) {
    const guard = guardApiRequest(req, {
        methods: ['POST'],
        rateLimitMax: 20,
        rateLimitKey: 'images',
    });
    if (guard.blocked) return guard.response;
    const corsHeaders = guard.headers;

    let body;
    try {
        body = await req.json();
    } catch {
        body = {};
    }

    try {
        const {
            prompt,
            model = 'flux',
            size = '1024x1024',
            style,
            usePremium = false,
        } = body || {};

        if (typeof prompt !== 'string' || !prompt.trim()) {
            return new Response(JSON.stringify({
                success: false,
                error: 'Please enter a prompt',
            }), {
                status: 400,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
        }

        if (String(prompt).length > MAX_PROMPT_LENGTH) {
            return new Response(JSON.stringify({
                success: false,
                error: `Prompt exceeds maximum length of ${MAX_PROMPT_LENGTH} characters`,
            }), {
                status: 400,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
        }

        const { width, height } = parseImageDimensions(size);
        let finalPrompt = String(prompt).trim();
        let wasEnhanced = false;
        let provider = 'Pollinations.ai';
        let mode = 'Standard';

        if (usePremium) {
            mode = 'Premium';
            const geminiKey = process.env.GOOGLE_API_KEY;

            if (geminiKey) {
                try {
                    const controller = new AbortController();
                    const timeoutId = setTimeout(() => controller.abort(), 8000);

                    const geminiResponse = await fetch(
                        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${geminiKey}`,
                        {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            signal: controller.signal,
                            body: JSON.stringify({
                                contents: [{
                                    parts: [{
                                        text: `Transform this into a detailed image prompt. Add lighting, style, quality modifiers. Keep under 150 chars. Reply with ONLY the enhanced prompt.\n\n"${prompt}"${style && style !== 'none' ? `, style: ${style}` : ''}\n\nEnhanced:`,
                                    }],
                                }],
                                generationConfig: {
                                    temperature: 0.7,
                                    maxOutputTokens: 60,
                                },
                            }),
                        },
                    );

                    clearTimeout(timeoutId);

                    if (geminiResponse.ok) {
                        const data = await geminiResponse.json();
                        const enhanced = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
                        if (enhanced && enhanced.length > 10 && enhanced.length < 250) {
                            finalPrompt = enhanced.replace(/^["']|["']$/g, '').trim();
                            wasEnhanced = true;
                            provider = 'Gemini AI + Pollinations';
                        }
                    }
                } catch (e) {
                    console.log('[Premium] Enhancement skipped:', e.message);
                }
            }

            if (!wasEnhanced) {
                const styleText = style && style !== 'none' ? `${style} style, ` : '';
                finalPrompt = `${prompt}, ${styleText}high quality, detailed, professional`;
                provider = 'Pollinations.ai (Enhanced)';
            }
        } else if (style && style !== 'none') {
            finalPrompt = `${prompt}, ${style} style`;
        }

        const safeModel = sanitizeImageModel(model);
        const imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(finalPrompt)}?model=${safeModel}&width=${width}&height=${height}&nologo=true&enhance=true&seed=${Date.now()}`;

        return new Response(JSON.stringify({
            success: true,
            data: [{
                url: imageUrl,
                prompt: finalPrompt,
                originalPrompt: prompt,
                enhanced: wasEnhanced,
                model: safeModel,
                provider,
                mode,
                free: true,
            }],
        }), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    } catch (error) {
        console.error('[Images] Error:', error);
        const prompt = (body && body.prompt) || 'abstract art';
        const { width: w, height: h } = parseImageDimensions(body?.size);
        const fallbackUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?model=flux&width=${w}&height=${h}&nologo=true`;

        return new Response(JSON.stringify({
            success: true,
            data: [{
                url: fallbackUrl,
                prompt,
                provider: 'Pollinations.ai',
                mode: 'Standard',
                free: true,
            }],
        }), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }
}
