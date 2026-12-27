import { ReadableStream } from 'node:stream/web';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import GrokipediaPanel from '../components/features/GrokipediaPanel';

afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
});

function search(stream, deep = false) {
    vi.stubGlobal(
        'IntersectionObserver',
        class {
            observe() {}
            disconnect() {}
        }
    );
    vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response(stream))
    );
    render(<GrokipediaPanel isOpen onClose={vi.fn()} />);
    if (!deep) fireEvent.click(screen.getByText('Deep Research ON'));
    const input = screen.getByPlaceholderText('Search anything...');
    fireEvent.change(input, { target: { value: 'Mars' } });
    fireEvent.keyDown(input, { key: 'Enter' });
}
const delta = 'event: delta\ndata: {"content":"First paragraph."}\n\n';
const done = 'event: done\ndata: {}\n\n';
const deepDelta = 'data: {"type":"content","delta":"First paragraph."}\n\n';

it.each([
    ['server error', delta + 'event: error\ndata: {"message":"failed"}\n\n', false],
    ['interrupted response', delta, false],
    ['empty response', done, false],
    ['interrupted research', deepDelta, true],
    ['deep error', deepDelta + 'data: {"type":"error"}\n\n', true],
])('marks an incomplete article on %s', async (_, stream, deep) => {
    search(stream, deep);
    expect((await screen.findByRole('alert')).textContent).toMatch(/incomplete/i);
    if (stream !== done) expect(screen.getByText('First paragraph.')).toBeTruthy();
    expect(screen.queryByText(/AI-Verified/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Share' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Copy' })).toBeNull();
});

it.each([true, false])(
    'keeps the original research mode when the toggle changes (deep %s)',
    async deep => {
        search(deep ? deepDelta + 'data: [DONE]\n\n' : delta + done, deep);
        await screen.findByRole('button', { name: 'Copy' });
        fireEvent.click(screen.getByText(deep ? 'Deep Research ON' : 'Deep Research OFF'));
        expect(
            screen.getByText(deep ? /No web sources were returned/ : /Web search was off/)
        ).toBeTruthy();
        expect(screen.queryByText(/AI-Verified/)).toBeNull();
        expect(screen.getByText(deep ? 'Deep Search' : 'Standard')).toBeTruthy();
    }
);

it('shows a complete terminal answer when there were no deltas', async () => {
    search('event: done\ndata: {"response":"Terminal answer."}\n\n');
    expect(await screen.findByText('Terminal answer.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Share' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
});

it('offers a clean retry when the current stream aborts during a read', async () => {
    const stream = new ReadableStream({
        pull(controller) {
            controller.error(new DOMException('Stream interrupted', 'AbortError'));
        },
    });
    search(stream);
    expect((await screen.findByRole('alert')).textContent).toMatch(/incomplete/i);
    vi.mocked(fetch).mockResolvedValueOnce(new Response(delta + done));
    fireEvent.keyDown(screen.getByPlaceholderText('Search anything...'), { key: 'Enter' });
    await screen.findByRole('button', { name: 'Copy' });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('First paragraph.')).toBeTruthy();
});

function bytes(s) {
    return new ReadableStream({
        start(c) {
            for (const n of new TextEncoder().encode(s)) c.enqueue(Uint8Array.of(n));
            c.close();
        },
    });
}
it.each([true, false])('renders fragmented Unicode and latches completion %s', async deep => {
    const line = deep ? deepDelta : delta;
    const end = deep ? 'data: [DONE]\n\n' : done;
    search(
        bytes((line.replace('First paragraph.', 'मंगल ग्रह') + end + line).replaceAll('\n', '\r\n')),
        deep
    );
    await screen.findByRole('button', { name: 'Copy' });
    expect(screen.getByText('मंगल ग्रह')).toBeTruthy();
    expect(screen.queryByText('First paragraph.')).toBeNull();
});
it('shows returned sources in deep mode', async () => {
    search(
        bytes(
            'data: {"type":"metadata","sources":[{"title":"Mars","url":"https://science.nasa.gov/mars/"}]}\n\n' +
                deepDelta +
                'data: [DONE]\n\n'
        ),
        true
    );
    await screen.findByRole('button', { name: 'Copy' });
    expect(screen.getByText('Web Sources')).toBeTruthy();
    expect(screen.queryByText(/No web sources/)).toBeNull();
});
it.each([true, false])(
    'keeps mode disclosure when generated article includes references %s',
    async deep => {
        const text = 'Mars.\n\n## References\n1. https://science.nasa.gov/mars/';
        const message = deep
            ? 'data: ' + JSON.stringify({ type: 'content', delta: text }) + '\n\ndata: [DONE]\n\n'
            : 'event: delta\ndata: ' + JSON.stringify({ content: text }) + '\n\n' + done;
        search(message, deep);
        await screen.findByRole('button', { name: 'Copy' });
        expect(
            screen.queryByText(deep ? /No web sources were returned/ : /Web search was off/)
        ).toBeTruthy();
    }
);

it.each([false, true])(
    'counts only usable sources alongside article links (real %s)',
    async real => {
        const sources = [{ title: 'Search Unavailable' }, { title: 'AI Summary', url: '' }];
        if (real) sources.push({ title: 'Mars', url: 'https://science.nasa.gov/mars/' });
        const content = {
            type: 'content',
            delta: 'Mars.\n\n## References\n1. https://example.org/mars',
        };
        search(
            'data: ' +
                JSON.stringify({ type: 'metadata', sources }) +
                '\n\n' +
                'data: ' +
                JSON.stringify(content) +
                '\n\ndata: [DONE]\n\n',
            true
        );
        await screen.findByRole('button', { name: 'Copy' });
        expect(Boolean(screen.queryByText('Web Sources'))).toBe(real);
        expect(Boolean(screen.queryByText(/No web sources were returned/))).toBe(!real);
        expect(screen.getByText(real ? '1 source' : '0 sources')).toBeTruthy();
    }
);

it('keeps linked results whose titles mention summaries or knowledge bases', async () => {
    const sources = [
        { title: 'AI Summary', url: '' },
        { title: 'OpenAI Summary', url: 'https://example.org/report' },
        { title: 'Best AI summary tools', url: 'https://example.org/tools' },
        { title: 'Building an AI Knowledge Base', url: 'https://example.org/guide' },
    ];
    const metadata = JSON.stringify({ type: 'metadata', sources });
    search('data: ' + metadata + '\n\n' + deepDelta + 'data: [DONE]\n\n', true);
    await screen.findByRole('button', { name: 'Copy' });
    expect(screen.getByText('3 sources')).toBeTruthy();
    expect(screen.getByText('Web Sources')).toBeTruthy();
    for (const source of sources.slice(1)) {
        expect(screen.getAllByRole('link').some(link => link.href === source.url)).toBe(true);
    }
});
