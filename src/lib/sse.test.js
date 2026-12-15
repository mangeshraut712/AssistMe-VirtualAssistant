import { describe, expect, it } from 'vitest';
import { createSseReader } from './sse';

describe('createSseReader', () => {
    it('reassembles a JSON event and a multibyte character split across chunks', () => {
        const payload = 'data: {"type":"content","delta":"🙂"}\n\n';
        const bytes = new TextEncoder().encode(payload);
        const splitAt = bytes.length - 2;
        const reader = createSseReader();

        expect(reader.push(bytes.slice(0, splitAt))).toEqual([]);
        expect(reader.push(bytes.slice(splitAt))).toEqual([{ type: 'content', delta: '🙂' }]);
    });

    it('emits done and keeps a trailing partial line until finish', () => {
        const reader = createSseReader();
        const first = new TextEncoder().encode('data: {"type":"content","delta":"hel');
        expect(reader.push(first)).toEqual([]);

        const second = new TextEncoder().encode('lo"}\ndata: [DONE]\n');
        expect(reader.push(second)).toEqual([
            { type: 'content', delta: 'hello' },
            { type: 'done' },
        ]);
    });

    it.each(['\r', '\r\n', '\n'])('accepts SSE line endings %j across chunk boundaries', ending => {
        const payload = [':comment', 'data: {"type":"content","delta":"🙂"}', 'data: [DONE]', ''].join(ending);
        const bytes = new TextEncoder().encode(payload);

        for (let offset = 1; offset < bytes.length; offset++) {
            const reader = createSseReader();
            expect([
                ...reader.push(bytes.slice(0, offset)),
                ...reader.push(bytes.slice(offset)),
                ...reader.finish(),
            ]).toEqual([{ type: 'content', delta: '🙂' }, { type: 'done' }]);
        }
    });
});
