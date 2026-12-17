import { afterEach, describe, expect, it, vi } from 'vitest';
import handler from '../tts.js';

const ORIGIN = 'https://mangeshraut712.github.io';
const AUDIO = { candidates: [{ content: { parts: [{ inlineData: { data: 'UklGRg==', mimeType: 'audio/wav' } }] } }] };

function ttsRequest(body) {
  return new Request('https://example.test/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify(body),
  });
}

describe('TTS fallback to flash', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('falls back to flash when the default native model is rejected', async () => {
    vi.stubEnv('GOOGLE_API_KEY', 'test-key');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('generateContent is not supported', { status: 404 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(AUDIO), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await handler(ttsRequest({ text: 'hello' }));
    expect(String(fetchMock.mock.calls[0][0])).toContain('native-audio-dialog');
    expect(String(fetchMock.mock.calls[1][0])).toContain('gemini-2.5-flash-preview-tts');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.model).toBe('gemini-2.5-flash-preview-tts');
  });

  it('does not retry flash on itself and reports the upstream failure', async () => {
    vi.stubEnv('GOOGLE_API_KEY', 'test-key');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchMock = vi.fn(async () => new Response('quota', { status: 429 }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await handler(ttsRequest({ text: 'hello', model: 'flash' }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.status).toBe(503);
    expect((await res.json()).fallback).toBe(true);
  });

  it('treats an unknown model name as flash, so there is nothing to fall back to', async () => {
    vi.stubEnv('GOOGLE_API_KEY', 'test-key');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchMock = vi.fn(async () => new Response('bad', { status: 500 }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await handler(ttsRequest({ text: 'hello', model: 'turbo' }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.status).toBe(503);
  });
});
