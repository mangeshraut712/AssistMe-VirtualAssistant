import { ReadableStream } from 'node:stream/web';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import App from '../App';
import { LOCAL_MODEL } from '../lib/localTools';

afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
});

function openApp() {
    render(
        <MemoryRouter>
            <App />
        </MemoryRouter>
    );
}

const change = (label, value) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = name => fireEvent.click(screen.getByRole('button', { name }));

it('applies local commands to an existing draft and keeps local history out of AI requests', async () => {
    const fetch = vi
        .fn()
        .mockResolvedValue(new Response('event: delta\ndata: {"content":"Hello there"}\n\n'));
    vi.stubGlobal('fetch', fetch);
    openApp();
    const ai = screen.getByLabelText('Model').value;
    change('Model', LOCAL_MODEL);
    change('Message', 'hello world');
    click('Count words');
    expect(screen.getByLabelText('Message').value).toBe('Count words: hello world');
    click('Send message');
    expect(screen.getByRole('log').textContent).toContain('2 words · 11 characters');
    expect(fetch).not.toHaveBeenCalled();
    change('Model', ai);
    change('Message', 'a question');
    click('Send message');
    await waitFor(() => expect(screen.getByRole('log').textContent).toContain('Hello there'));
    expect(JSON.parse(fetch.mock.calls[0][1].body).messages).toEqual([
        { role: 'user', content: 'a question' },
    ]);
});

it('keeps drafts separate on desktop and searches message bodies', () => {
    localStorage.setItem(
        'conversations',
        JSON.stringify([
            { id: 1, title: 'Notes', messages: [{ role: 'user', content: 'hidden needle' }] },
        ])
    );
    openApp();
    change('Message', 'draft');
    click('New Chat');
    expect(screen.getByLabelText('Message').value).toBe('');
    change('Search chats', 'NEEDLE');
    click('Open Notes');
    expect(screen.getByLabelText('Message').value).toBe('draft');
    expect(screen.getByLabelText('Search chats').value).toBe('');
});

it('replaces the previous AI suggestion and preserves the draft', () => {
    openApp();
    change('Message', 'my trip');
    click('Help me write');
    click('Help me write');
    expect(screen.getByLabelText('Message').value).toBe(
        'Draft a short, friendly email about my trip'
    );
    click('Brainstorm');
    expect(screen.getByLabelText('Message').value).toBe(
        'Suggest five different approaches to my trip'
    );
});

it('preserves nearby reading positions until the user jumps to the latest message', () => {
    openApp();
    change('Model', LOCAL_MODEL);
    change('Message', 'Count words: one');
    click('Send message');
    const log = screen.getByRole('log');
    Object.defineProperties(log, {
        scrollHeight: { value: 1000 },
        clientHeight: { value: 400 },
    });
    const jump = { name: 'Scroll to latest messages' };
    fireEvent.scroll(log, { target: { scrollTop: 300 } });
    expect(screen.getByRole('button', jump)).toBeTruthy();
    fireEvent.scroll(log, { target: { scrollTop: 550 } });
    expect(screen.queryByRole('button', jump)).toBeNull();
    expect(log.scrollTop).toBe(550);
    change('Message', 'Count words: two');
    click('Send message');
    expect(log.scrollTop).toBe(550);
    fireEvent.scroll(log, { target: { scrollTop: 300 } });
    fireEvent.click(screen.getByRole('button', jump));
    expect(log.scrollTop).toBe(log.scrollHeight);
});

it('keeps partial replies out of live announcements until the stream finishes', async () => {
    let stream;
    const body = new ReadableStream({
        start(controller) {
            stream = controller;
        },
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body)));
    openApp();
    change('Message', 'hello');
    click('Send message');
    const log = screen.getByRole('log');
    stream.enqueue(new TextEncoder().encode('data: {"content":"Partial"}\n\n'));
    await waitFor(() => expect(log.textContent).toContain('Partial'));
    expect(log.getAttribute('aria-live')).toBe('off');
    expect(log.getAttribute('aria-busy')).toBe('true');
    stream.enqueue(new TextEncoder().encode('data: {"content":" reply"}\n\n'));
    stream.close();
    await waitFor(() => expect(log.getAttribute('aria-busy')).toBe('false'));
    expect(log.textContent).toContain('Partial reply');
    expect(screen.getByRole('status').textContent).toBe('Reply ready.');
});
