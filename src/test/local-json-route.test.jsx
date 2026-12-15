import { fireEvent, render, screen } from '@testing-library/react';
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
