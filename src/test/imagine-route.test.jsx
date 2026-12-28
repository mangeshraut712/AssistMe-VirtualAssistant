import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import App from '../App';

afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
});

async function submit(base) {
    const request = vi.fn(async url =>
        url.endsWith('/image-status')
            ? new Response('{"detail":"Not found"}', { status: 404 })
            : Response.json({ success: true, data: [{ url: 'https://example.test/fixture.png' }] })
    );
    vi.stubGlobal('fetch', request);
    render(
        <MemoryRouter initialEntries={['/settings']}>
            <Link to="/imagine">Open Imagine</Link>
            <App />
        </MemoryRouter>
    );
    fireEvent.change(await screen.findByLabelText('Backend URL'), { target: { value: base } });
    fireEvent.click(screen.getByText('Open Imagine'));
    const input = await screen.findByPlaceholderText('Describe your imagination...');
    fireEvent.change(input, { target: { value: 'Synthetic prompt' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    return { input, request };
}

it.each(['https://example.test/custom/', ''])(
    'routes Imagine through %s even without premium support',
    async base => {
        const { input, request } = await submit(base);
        const prefix = base.replace(/\/$/, '');
        await waitFor(() => expect(input.value).toBe(''));
        expect(request.mock.calls.map(([url]) => url)).toEqual([
            prefix + '/api/gemini/image-status',
            prefix + '/api/images/generate',
        ]);
        expect(JSON.parse(request.mock.calls[1][1].body).prompt).toBe('Synthetic prompt');
    }
);

it('retains the draft and asks for a valid backend when the setting is incomplete', async () => {
    const { input, request } = await submit('unfinished');
    expect(request).not.toHaveBeenCalled();
    expect(input.value).toBe('Synthetic prompt');
    expect(await screen.findByText(/Backend URL in Settings/)).toBeTruthy();
});
