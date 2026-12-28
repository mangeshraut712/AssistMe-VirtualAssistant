import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ImageGenerationPanel from './ImageGenerationPanel';

const mockFetch = generateReply => {
    vi.stubGlobal(
        'fetch',
        vi.fn(async url => {
            if (String(url).includes('image-status')) {
                return { json: async () => ({ available: false }) };
            }
            return generateReply();
        })
    );
};

const submit = prompt => {
    const input = screen.getByPlaceholderText('Describe your imagination...');
    fireEvent.change(input, { target: { value: prompt } });
    fireEvent.keyDown(input, { key: 'Enter' });
    return input;
};

describe('ImageGenerationPanel prompt box', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it('submits only after composition is complete', async () => {
        const request = vi.fn(async () => ({ json: async () => ({ success: false }) }));
        mockFetch(request);
        render(<ImageGenerationPanel isOpen onClose={vi.fn()} />);
        const input = screen.getByPlaceholderText('Describe your imagination...');
        fireEvent.change(input, { target: { value: 'とうきょう' } });

        expect(fireEvent.keyDown(input, { key: 'Enter', isComposing: true })).toBe(true);
        fireEvent.compositionEnd(input);
        const confirm = { key: 'Enter', isComposing: false, keyCode: 229 };
        expect(fireEvent.keyDown(input, confirm)).toBe(true);
        expect(request).not.toHaveBeenCalled();
        fireEvent.change(input, { target: { value: '東京' } });
        fireEvent.keyDown(input, { key: 'Enter', keyCode: 13 });

        await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    });

    it('keeps the prompt when generation fails so it can be retried', async () => {
        mockFetch(async () => ({ json: async () => ({ success: false, error: 'Rate limited' }) }));
        render(<ImageGenerationPanel isOpen onClose={vi.fn()} />);

        const input = submit('a red fox in snow');

        expect(await screen.findByText(/Rate limited/)).toBeTruthy();
        expect(input.value).toBe('a red fox in snow');
    });

    it('keeps the prompt when the server asks to fall back to standard mode', async () => {
        mockFetch(async () => ({
            json: async () => ({ fallbackToStandard: true, error: 'Premium is busy' }),
        }));
        render(<ImageGenerationPanel isOpen onClose={vi.fn()} />);

        const input = submit('a red fox in snow');

        expect(await screen.findByText(/Premium is busy/)).toBeTruthy();
        expect(input.value).toBe('a red fox in snow');
    });

    it('clears the prompt after an image is generated', async () => {
        mockFetch(async () => ({
            json: async () => ({
                success: true,
                data: [{ url: 'https://example.test/fox.png', prompt: 'a red fox in snow' }],
            }),
        }));
        render(<ImageGenerationPanel isOpen onClose={vi.fn()} />);

        const input = submit('a red fox in snow');

        await waitFor(() => expect(input.value).toBe(''));
    });
});

describe('Imagine gallery', () => {
    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    async function gallery(details = {}) {
        mockFetch(() => ({
            json: async () => ({ success: true, data: [{ url: '/preview.png', ...details }] }),
        }));
        render(<ImageGenerationPanel isOpen onClose={vi.fn()} />);
        submit('snowy hills');
        return screen.findByRole('img');
    }

    it('retains the submitted prompt for URL-only results', async () => {
        expect((await gallery()).alt).toBe('snowy hills');
    });

    it('requests a fresh preview on each retry, preserving the provider prompt', async () => {
        let image = await gallery({ prompt: 'mountain range' });
        for (let attempt = 0; attempt < 2; attempt++) {
            fireEvent.error(image);
            fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
            const next = screen.getByRole('img', { name: 'mountain range' });
            expect(next).not.toBe(image);
            expect(next.getAttribute('src')).toBe('/preview.png');
            image = next;
        }
        fireEvent.load(image);
        expect(screen.queryByText('Failed to load')).toBeNull();
    });

    it('reports an interrupted download without opening a new tab', async () => {
        await gallery();
        const open = vi.spyOn(window, 'open').mockImplementation(() => null);
        fetch.mockRejectedValueOnce(new TypeError('Offline'));
        fireEvent.click(screen.getByRole('button', { name: 'Download image' }));
        expect((await screen.findByRole('alert')).textContent).toMatch(/could not download/i);
        expect(open).not.toHaveBeenCalled();
    });

    it.each([
        [429, 'image/png', false],
        [200, 'text/html', false],
        [204, 'image/png', false],
        [200, 'image/png', true],
    ])('handles HTTP %i with %s during download', async (status, type, valid) => {
        await gallery();
        const create = vi.fn(() => 'blob:preview');
        const revoke = vi.fn();
        vi.stubGlobal('URL', class extends URL {
            static createObjectURL = create;
            static revokeObjectURL = revoke;
        });
        const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
        fetch.mockResolvedValueOnce(new Response(status === 204 ? null : 'fixture', { status, headers: { 'Content-Type': type } }));
        fireEvent.click(screen.getByRole('button', { name: 'Download image' }));
        if (valid) {
            await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:preview'));
            expect(click).toHaveBeenCalledTimes(1);
        } else {
            await screen.findByText(/could not download/i);
            expect(create).not.toHaveBeenCalled();
            expect(click).not.toHaveBeenCalled();
        }
    });
});
