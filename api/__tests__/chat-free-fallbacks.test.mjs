import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import handler from '../chat.js';

// Free model ids OpenRouter no longer lists (checked against /api/v1/models on 18 Dec 2026).
// A retired id in the fallback chain only burns one of the five attempts.
const RETIRED_FREE_MODELS = [
  'nvidia/nemotron-3-super-120b-a12b:free',
  'google/gemini-2.0-flash-001:free',
  'google/gemini-2.0-flash-exp:free',
  'meta-llama/llama-3.3-70b-instruct:free',
  'x-ai/grok-4.1-fast:free',
];

const ORIGIN = 'https://mangeshraut712.github.io';

describe('chat free-model fallbacks', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('never falls back to a retired free model', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', 'test-key');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const tried = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url, init) => {
        tried.push(JSON.parse(init.body).model);
        return new Response('{"error":{"message":"No endpoints found"}}', { status: 404 });
      }),
    );

    const res = await handler(
      new Request('https://example.test/api/chat/text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
        body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }], stream: false }),
      }),
    );

    expect(res.status).toBe(404);
    expect(tried.length).toBeGreaterThan(1);
    expect(tried.filter((m) => RETIRED_FREE_MODELS.includes(m))).toEqual([]);
    expect(tried.every((m) => m === 'openrouter/free' || m.endsWith(':free'))).toBe(true);
  });

  it('keeps the backend provider fallback list free of retired free models', () => {
    const source = readFileSync(resolve(process.cwd(), 'backend/app/providers/openrouter.py'), 'utf8');
    const lists = source.slice(source.indexOf('DEFAULT_MODELS'), source.indexOf('def __init__'));
    for (const retired of RETIRED_FREE_MODELS) {
      expect(lists).not.toContain(`'${retired}'`);
      expect(lists).not.toContain(`"${retired}"`);
    }
  });
});
