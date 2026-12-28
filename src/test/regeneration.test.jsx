import { LOCAL_MODEL } from '../lib/localTools';
import { ReadableStream } from 'node:stream/web';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import App from '../App';

afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
});

function setup(fetchMock) {
    vi.stubGlobal('fetch', fetchMock);
    const messages = [
        { role: 'user', content: 'First question' },
        { role: 'assistant', content: 'Original reply' },
        { role: 'user', content: 'Follow-up question' },
        { role: 'assistant', content: 'Follow-up reply' },
    ];
    localStorage.setItem('conversations', JSON.stringify([{ id: 1, title: 'Demo', messages }]));
    const open = () =>
        render(
            <MemoryRouter>
                <App />
            </MemoryRouter>
        );
    const view = open();
    return { messages, view, open };
}
const saved = () => JSON.parse(localStorage.getItem('conversations'))[0].messages;
const regenerate = () => fireEvent.click(screen.getAllByRole('button', { name: 'Regenerate' })[0]);

it('retains the entire saved conversation on regeneration failure, including after reload', async () => {
    const { messages, view, open } = setup(vi.fn().mockRejectedValue(new Error('offline')));
    regenerate();
    await waitFor(() => expect(screen.getByRole('log').getAttribute('aria-busy')).toBe('false'));
    expect(saved()).toEqual(messages);
    expect(screen.getByRole('alert').textContent).toContain('Regenerate');
    view.unmount();
    open();
    for (const { content } of messages) {
        expect(screen.getByRole('log').textContent).toContain(content);
    }
});

it('previews regenerated tokens but only replaces saved turns after completion', async () => {
    let stream;
    const body = new ReadableStream({
        start(controller) {
            stream = controller;
        },
    });
    const { messages } = setup(vi.fn().mockResolvedValue(new Response(body)));
    regenerate();
    stream.enqueue(new TextEncoder().encode('data: {"content":"Replacement"}\n\n'));
    await screen.findByText('Replacement');
    expect(saved()).toEqual(messages);
    stream.close();
    await waitFor(() =>
        expect(saved().map(m => m.content)).toEqual(['First question', 'Replacement'])
    );
});

it('still saves the retry prompt for a failed new message', async () => {
    setup(vi.fn().mockRejectedValue(new Error('offline')));
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Next' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    await waitFor(() => expect(saved().at(-1).metadata?.failed).toBe(true));
    expect(saved()).toHaveLength(6);
});

it.each([
    ['blank completion', 'event: delta\ndata: {"content":" "}\n\nevent: done\ndata: {}\n\n'],
    [
        'interrupted preview',
        'event: delta\ndata: {"content":"Partial"}\n\nevent: error\ndata: {"message":"Offline"}\n\n',
    ],
])('preserves later turns after %s and commits a successful retry', async (_, wire) => {
    const request = vi
        .fn()
        .mockResolvedValueOnce(new Response(wire))
        .mockResolvedValueOnce(
            new Response(
                'event: delta\ndata: {"content":"New answer"}\n\nevent: done\ndata: {"model":"demo/retry"}\n\n'
            )
        );
    const { messages } = setup(request);
    regenerate();
    await screen.findByRole('alert');
    expect(saved()).toEqual(messages);
    expect(screen.getByRole('log').textContent).toContain('Follow-up reply');
    regenerate();
    await waitFor(() => expect(saved().at(-1).metadata?.model).toBe('demo/retry'));
    expect(saved().map(m => m.content)).toEqual(['First question', 'New answer']);
    expect(screen.queryByRole('alert')).toBeNull();
});

it('does not announce a ready reply when regeneration restores a new turn', async () => {
    const request = vi
        .fn()
        .mockResolvedValueOnce(new Response('data: {"content":"First answer"}\n\n'))
        .mockRejectedValueOnce(new Error('offline'));
    setup(request);
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Next' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Reply ready.'));
    regenerate();
    await screen.findByRole('alert');
    expect(screen.getByRole('status').textContent).toBe('');
    expect(saved().at(-1).content).toBe('First answer');
});

it('hides retry guidance when the model no longer offers regeneration', async () => {
    setup(vi.fn().mockRejectedValue(new Error('offline')));
    regenerate();
    await screen.findByRole('alert');
    fireEvent.change(screen.getByLabelText('Model'), { target: { value: LOCAL_MODEL } });
    expect(screen.queryByRole('button', { name: 'Regenerate' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
});
