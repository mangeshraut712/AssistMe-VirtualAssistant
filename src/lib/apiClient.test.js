import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApiClient } from './apiClient';

function streamingResponse(chunks) {
    const encoder = new TextEncoder();
    let index = 0;

    return {
        ok: true,
        body: {
            getReader() {
                return {
                    async read() {
                        if (index >= chunks.length) return { done: true };
                        const chunk = chunks[index++];
                        return { done: false, value: typeof chunk === 'string' ? encoder.encode(chunk) : chunk };
                    },
                };
            },
        },
    };
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('createApiClient streamChat', () => {
    it('trims whitespace before joining the backend path', async () => {
        const fetch = vi.fn().mockResolvedValue(streamingResponse([]));
        vi.stubGlobal('fetch', fetch);
        await createApiClient({ baseUrl: '  https://api.example.test/base///  ' }).streamChat({
            messages: [],
        });
        expect(fetch.mock.calls[0][0]).toBe('https://api.example.test/base/api/chat/stream');
    });

    it.each(['\r', '\r\n', '\n'])('keeps named events across every %j chunk split', async eol => {
        const stream = [
            'event: delta',
            'data: {"content":"Hello"}',
            '',
            'event: done',
            'data: {"model":"example"}',
            '',
            'data: {"metadata":{"tokens":1}}',
        ].join(eol);
        for (let split = 0; split <= stream.length; split++) {
            const chunks = [stream.slice(0, split), '', stream.slice(split)];
            vi.stubGlobal('fetch', async () => streamingResponse(chunks));
            const events = [];
            await createApiClient().streamChat({
                messages: [],
                onDelta: text => events.push(text),
                onDone: data => events.push(data.model),
                onMetadata: data => events.push(data.tokens),
            });
            expect(events, `split at ${split}`).toEqual(['Hello', 'example', 1]);
        }
    });

    it('decodes mixed line endings and UTF-8 one byte at a time', async () => {
        const stream = 'event: delta\rdata: {"content":"朝"}\r\nevent: done\r\ndata: {"model":"例"}\n';
        const bytes = new TextEncoder().encode(stream);
        const chunks = Array.from(bytes, byte => Uint8Array.of(byte));
        vi.stubGlobal('fetch', async () => streamingResponse(chunks));
        const events = [];
        await createApiClient().streamChat({
            messages: [],
            onDelta: text => events.push(text),
            onDone: data => events.push(data.model),
        });
        expect(events).toEqual(['朝', '例']);
    });

    it('flushes a terminal done event without a trailing newline', async () => {
        const onDone = vi.fn();
        vi.stubGlobal(
            'fetch',
            vi
                .fn()
                .mockResolvedValue(
                    streamingResponse([
                        'event: done\ndata: {"id":"request-1","usage":{"tokens":4}}',
                    ])
                )
        );

        await createApiClient().streamChat({ messages: [], onDone });

        expect(onDone).toHaveBeenCalledTimes(1);
        expect(onDone).toHaveBeenCalledWith({ id: 'request-1', usage: { tokens: 4 } });
    });

    it('surfaces server error events even when the message mentions JSON', async () => {
        const onError = vi.fn((err) => {
            const message = typeof err === 'string' ? err : err?.message || 'Stream error';
            throw new Error(message);
        });
        const onDelta = vi.fn();
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue(
                streamingResponse([
                    'data: {"content":"Hello"}\n\n',
                    'data: {"error":{"message":"Upstream model returned invalid JSON"}}\n\n',
                ])
            )
        );

        await expect(
            createApiClient().streamChat({ messages: [], onDelta, onError })
        ).rejects.toThrow('Upstream model returned invalid JSON');
        expect(onDelta).toHaveBeenCalledWith('Hello', expect.anything());
        expect(onError).toHaveBeenCalledTimes(1);
    });
});

describe('createApiClient error messages', () => {
    const failing = (status, body) => ({
        ok: false,
        status,
        statusText: 'Unprocessable Entity',
        headers: { get: () => 'application/json' },
        json: async () => body,
    });

    it('turns a FastAPI validation error list into readable text', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue(
                failing(422, {
                    detail: [
                        { loc: ['body', 'messages'], msg: 'Field required', type: 'missing' },
                        { loc: ['body', 'model'], msg: 'Input should be a string', type: 'string_type' },
                    ],
                })
            )
        );

        await expect(createApiClient().streamChat({ messages: [] })).rejects.toThrow(
            'Field required; Input should be a string'
        );
    });

    it('reads message from an object detail and keeps string details as they are', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValueOnce(failing(400, { detail: { message: 'Too many requests' } }))
        );
        await expect(createApiClient().streamChat({ messages: [] })).rejects.toThrow('Too many requests');

        vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(failing(403, { detail: 'Forbidden' })));
        await expect(createApiClient().streamChat({ messages: [] })).rejects.toThrow('Forbidden');
    });
});
