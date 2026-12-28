import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import App from '../App';

afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
});

it('opens the JSON utility from the sidebar and formats without sending a request', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    render(
        <MemoryRouter>
            <App />
        </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'JSON formatter' }));
    const input = await screen.findByLabelText('JSON input');

    fireEvent.change(input, { target: { value: '{"order":9007199254740993}' } });
    fireEvent.click(screen.getByRole('button', { name: 'Format' }));
    expect(screen.getByLabelText('JSON output').value).toBe('{\n  "order": 9007199254740993\n}');

    fireEvent.click(screen.getByRole('button', { name: 'Minify' }));
    expect(screen.getByLabelText('JSON output').value).toBe('{"order":9007199254740993}');

    fireEvent.change(input, { target: { value: '{"order":}' } });
    expect(screen.getByLabelText('JSON output').value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Format' }));
    expect(screen.getByRole('alert').textContent).toContain('Invalid JSON');
    expect(fetch).not.toHaveBeenCalled();
    expect(JSON.stringify(localStorage)).not.toContain('9007199254740993');
});

it.each(['metaKey', 'ctrlKey'])('opens chat search from a JSON draft with %s+K', async modifier => {
    render(
        <MemoryRouter initialEntries={['/tools/json/']}>
            <App />
        </MemoryRouter>
    );
    const input = await screen.findByLabelText('JSON input');
    fireEvent.change(input, { target: { value: '{"saved":true}' } });
    input.focus();
    expect(fireEvent.keyDown(input, { key: 'k', [modifier]: true })).toBe(false);
    const search = await screen.findByRole('searchbox', { name: 'Search chats' });
    await waitFor(() => expect(document.activeElement).toBe(search));
    fireEvent.change(search, { target: { value: 'draft' } });
    expect(input.value).toBe('{"saved":true}');
});

it('leaves composition and modified shortcuts in the JSON editor', async () => {
    render(
        <MemoryRouter initialEntries={['/tools/json']}>
            <App />
        </MemoryRouter>
    );
    const input = await screen.findByLabelText('JSON input');
    input.focus();
    for (const extra of [{ isComposing: true }, { altKey: true }, { shiftKey: true }]) {
        expect(fireEvent.keyDown(input, { key: 'k', ctrlKey: true, ...extra })).toBe(true);
    }
    expect(document.activeElement).toBe(input);
});

it.each(['ctrlKey', 'metaKey'])('leaves %s+K alone in the full-screen speed test', async modifier => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    render(
        <MemoryRouter initialEntries={['/speedtest']}>
            <App />
        </MemoryRouter>
    );
    const title = await screen.findByRole('heading', { name: 'Speedtest Ultra' }, { timeout: 4000 });
    expect(fireEvent.keyDown(title, { key: 'k', [modifier]: true })).toBe(true);
    expect(screen.queryByText(/^(Ctrl[+]|⌘)K$/)).toBeNull();
});
