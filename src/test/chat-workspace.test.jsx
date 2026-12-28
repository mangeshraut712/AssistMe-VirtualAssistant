import { ReadableStream } from 'node:stream/web';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
    let height = 1000;
    Object.defineProperties(log, {
        scrollHeight: { get: () => height },
        clientHeight: { value: 400 },
    });
    const jump = { name: 'Scroll to latest messages' };
    fireEvent.scroll(log, { target: { scrollTop: 300 } });
    expect(screen.getByRole('button', jump)).toBeTruthy();
    fireEvent.scroll(log, { target: { scrollTop: 550 } });
    expect(screen.queryByRole('button', jump)).toBeNull();
    expect(log.scrollTop).toBe(550);
    change('Message', 'Count words: two');
    height += 200;
    click('Send message');
    expect(log.scrollTop).toBe(550);
    expect(screen.getByRole('button', jump)).toBeTruthy();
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

it('scopes streaming and completion announcements to the chat that requested the reply', async () => {
    localStorage.setItem(
        'conversations',
        JSON.stringify([
            { id: 1, title: 'Active', messages: [] },
            {
                id: 2,
                title: 'Archive',
                messages: [
                    { role: 'assistant', content: 'Previous error', metadata: { failed: true } },
                ],
            },
        ])
    );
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

    const log = () => screen.getByRole('log');
    const status = () => screen.getByRole('status').textContent;
    expect(log().getAttribute('aria-busy')).toBe('true');
    expect(screen.getByLabelText('Message').disabled).toBe(true);
    click('Open Archive');
    expect(log().getAttribute('aria-busy')).toBe('false');
    expect(log().getAttribute('aria-live')).toBe('polite');
    expect(status()).toBe('');

    click('Open Active');
    expect(status()).toBe('Generating reply…');
    stream.enqueue(new TextEncoder().encode('data: {"content":"New response"}\n\n'));
    await waitFor(() => expect(log().textContent).toContain('New response'));
    click('Open Archive');
    const message = screen.getByRole('textbox', { name: 'Message' });
    const send = screen.getByRole('button', { name: 'Send message' });
    expect(message.disabled).toBe(false);
    expect(screen.getByRole('button', { name: 'Start Dictation' }).disabled).toBe(false);
    expect(screen.getByRole('button', { name: 'Advanced Voice Mode' }).disabled).toBe(false);
    const hint = screen.getByText(/another chat is receiving a reply/i);
    expect(message.getAttribute('aria-describedby')).toBe(hint.id);
    expect(send.getAttribute('aria-describedby')).toBe(hint.id);
    change('Message', 'draft');
    fireEvent.keyDown(message, { key: 'Enter' });
    fireEvent.click(send);
    expect(send.disabled).toBe(true);
    expect(message.value).toBe('draft');
    expect(fetch).toHaveBeenCalledTimes(1);
    stream.enqueue(new TextEncoder().encode('data: {"content":" arrived late"}\n\n'));
    stream.close();
    await waitFor(() => expect(send.disabled).toBe(false));
    expect(message.value).toBe('draft');
    expect(message.hasAttribute('aria-describedby')).toBe(false);
    expect(hint.isConnected).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(log().textContent).toContain('Previous error');
    expect(log().textContent).not.toContain('New response');
    expect(status()).toBe('');

    click('Open Active');
    expect(log().textContent).toContain('New response arrived late');
    expect(status()).toBe('');
    expect(screen.getByLabelText('Message').value).toBe('');
    click('Open Archive');
    expect(screen.getByLabelText('Message').value).toBe('draft');
});

it('keeps a new chat draft through a background reply and sends it only on a fresh Enter', async () => {
    let finish;
    const pending = new Promise(resolve => {
        finish = resolve;
    });
    const fetch = vi
        .fn()
        .mockReturnValueOnce(pending)
        .mockResolvedValueOnce(new Response('data: {"content":"Second answer"}\n\n'));
    vi.stubGlobal('fetch', fetch);
    openApp();
    change('Message', 'First topic');
    click('Send message');
    click('New Chat');
    const input = screen.getByLabelText('Message');
    expect(input.disabled).toBe(false);
    change('Message', 'Second topic');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(fetch).toHaveBeenCalledTimes(1);
    finish(new Response('data: {"content":"Late first answer"}\n\n'));
    await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Send message' }).disabled).toBe(false)
    );
    expect(input.value).toBe('Second topic');
    expect(screen.queryByRole('log')).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(screen.getByRole('log').textContent).toContain('Second answer'));
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetch.mock.calls[1][1].body).messages).toEqual([
        { role: 'user', content: 'Second topic' },
    ]);
    click('Open First topic');
    expect(screen.getByRole('log').textContent).toContain('Late first answer');
    expect(screen.getByRole('log').textContent).not.toContain('Second topic');
});

it.each(['Send', 'Enter', 'Regenerate', 'Local', 'Stop then local'])(
    'ends dictation on %s and ignores late results',
    async action => {
        const sessions = [];
        vi.stubGlobal(
            'SpeechRecognition',
            class {
                constructor() {
                    sessions.push(this);
                }
                start() {
                    this.onstart();
                }
                stop = vi.fn();
                abort = vi.fn();
            }
        );
        let finish;
        vi.stubGlobal(
            'fetch',
            () =>
                new Promise(resolve => {
                    finish = resolve;
                })
        );
        localStorage.setItem(
            'conversations',
            JSON.stringify([
                {
                    id: 1,
                    title: 'Notes',
                    messages: [
                        { role: 'user', content: 'Question' },
                        { role: 'assistant', content: 'Answer' },
                    ],
                },
            ])
        );
        openApp();
        const input = screen.getByLabelText('Message');
        const local = action === 'Local' || action === 'Stop then local';
        if (local) change('Model', LOCAL_MODEL);
        change('Message', 'draft');
        click('Start Dictation');
        const session = sessions.at(-1);
        const late = session.onresult;
        const result = { resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'late' } }] };
        if (local) {
            if (action === 'Stop then local') click('Stop Dictation');
            click('Send message');
            expect(input.value).toBe('');
            change('Message', 'new draft');
            await act(async () => late(result));
            expect(input.value).toBe('new draft');
            expect(session.abort).toHaveBeenCalledTimes(1);
            return;
        }
        if (action === 'Enter') fireEvent.keyDown(input, { key: 'Enter' });
        else click(action === 'Send' ? 'Send message' : 'Regenerate');
        await waitFor(() => expect(input.disabled).toBe(true));
        expect(session.abort).toHaveBeenCalledTimes(1);
        late(result);
        await act(async () => finish(new Response('data: {"content":"Done"}\n\n')));
        await waitFor(() => expect(input.disabled).toBe(false));
        expect(input.value).toBe(action === 'Regenerate' ? 'draft' : '');
        click('Start Dictation');
        expect(sessions.at(-1)).not.toBe(session);
        expect(screen.getByRole('button', { name: 'Stop Dictation' })).toBeTruthy();
    }
);

it('keeps the unused recognizer across typed local messages', () => {
    const sessions = [];
    vi.stubGlobal(
        'SpeechRecognition',
        class {
            constructor() {
                sessions.push(this);
            }
            abort = vi.fn();
        }
    );
    localStorage.setItem(
        'conversations',
        JSON.stringify([
            { id: 1, title: 'Notes', messages: [{ role: 'user', content: 'Question' }] },
        ])
    );
    openApp();
    change('Model', LOCAL_MODEL);
    const session = sessions.at(-1);
    change('Message', 'draft');
    click('Send message');
    expect(screen.getByLabelText('Message').value).toBe('');
    expect(session.abort).not.toHaveBeenCalled();
    expect(sessions.at(-1)).toBe(session);
});
