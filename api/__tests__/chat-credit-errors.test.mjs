import { afterEach, describe, expect, it, vi } from 'vitest';
import handler, { isCreditError } from '../chat.js';

const ORIGIN = 'https://mangeshraut712.github.io';
const DAILY_CAP =
  '{"error":{"message":"Rate limit exceeded: free-models-per-day. Add 10 credits to unlock 1000 free model requests per day","code":429}}';

function chatRequest() {
  return new Request('https://example.test/api/chat/text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }], stream: false }),
  });
}

describe('isCreditError', () => {
  it('treats 402 and real balance errors as credit problems', () => {
    expect(isCreditError(402, '')).toBe(true);
    expect(isCreditError(400, 'Insufficient credits')).toBe(true);
    expect(isCreditError(403, 'Your account balance is negative')).toBe(true);
    expect(isCreditError(403, 'Key credit limit exceeded')).toBe(true);
  });

  it('never treats a rate limit as an empty balance', () => {
    expect(isCreditError(429, DAILY_CAP)).toBe(false);
    expect(isCreditError(429, 'insufficient quota, add credits')).toBe(false);
  });

  it('ignores "negative" or "insufficient" when the error is not about money', () => {
    expect(isCreditError(400, 'max_tokens must not be negative')).toBe(false);
    expect(isCreditError(400, 'Insufficient context length for this prompt')).toBe(false);
  });
});

describe('chat handler with the free-model daily cap', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('keeps trying other free models and reports the rate limit, not empty credits', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', 'test-key');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(DAILY_CAP, { status: 429 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ choices: [{ message: { content: 'hello' } }], model: 'm' }), { status: 200 }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const res = await handler(chatRequest());
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect((await res.json()).response).toBe('hello');
  });

  it('returns the 429 and its message when every free model is capped', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', 'test-key');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn(async () => new Response(DAILY_CAP, { status: 429 })));

    const res = await handler(chatRequest());
    const body = await res.json();
    expect(res.status).toBe(429);
    expect(body.code).toBeUndefined();
    expect(body.error).toContain('free-models-per-day');
    expect(body.error).not.toContain('credits are empty or negative');
  });

  it('still stops early with the credits message on a real 402', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', 'test-key');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchMock = vi.fn(async () => new Response('{"error":{"message":"Insufficient credits"}}', { status: 402 }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await handler(chatRequest());
    expect(res.status).toBe(402);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((await res.json()).code).toBe('openrouter_credits');
  });
});
