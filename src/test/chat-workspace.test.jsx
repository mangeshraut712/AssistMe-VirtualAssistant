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
