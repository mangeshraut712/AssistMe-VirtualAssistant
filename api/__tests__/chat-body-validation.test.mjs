import { afterEach, describe, expect, it, vi } from 'vitest';
import handler from '../chat.js';

const ORIGIN = 'https://mangeshraut712.github.io';

function chatRequest(rawBody) {
  return new Request('https://example.test/api/chat/text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: rawBody,
  });
}

describe('chat handler request body validation', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it.each([
    ['broken JSON', '{"messages": ['],
    ['JSON null', 'null'],
    ['a JSON array', '[{"role":"user","content":"hi"}]'],
    ['a JSON string', '"hi"'],
  ])('answers 400 instead of 500 for %s', async (_label, rawBody) => {
    vi.stubEnv('OPENROUTER_API_KEY', 'test-key');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const res = await handler(chatRequest(rawBody));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/JSON object/);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers 400 when model is not a string instead of crashing on trim()', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', 'test-key');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const res = await handler(
      chatRequest(JSON.stringify({ messages: [{ role: 'user', content: 'hi' }], model: 42, stream: false })),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/model must be a string/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('treats a blank model as unset and uses the default free model', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', 'test-key');
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await handler(
      chatRequest(JSON.stringify({ messages: [{ role: 'user', content: 'hi' }], model: '   ', stream: false })),
    );
    expect(res.status).toBe(200);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).model).toBe('openrouter/free');
  });
});
