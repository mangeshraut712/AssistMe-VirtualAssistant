import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ImageGenerationPanel from './ImageGenerationPanel';

const imageUrl = 'https://example.test/image.png';
const prompt = 'a fox in snow';

describe('image gallery clipboard feedback', () => {
    let originalClipboard;

    beforeEach(() => {
        originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
        vi.stubGlobal(
            'fetch',
            vi.fn(async url => {
                if (url === '/api/gemini/image-status') {
                    return { json: async () => ({ available: false }) };
                }
                if (url === '/api/images/generate') {
                    return {
                        json: async () => ({ success: true, data: [{ url: imageUrl, prompt }] }),
                    };
                }
                throw new Error('Unexpected fetch');
            })
        );
    });

    afterEach(() => {
        if (originalClipboard) {
            Object.defineProperty(navigator, 'clipboard', originalClipboard);
        } else {
            delete navigator.clipboard;
        }
        vi.unstubAllGlobals();
    });

    async function openGallery(writeText) {
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText },
        });
        const { container } = render(<ImageGenerationPanel isOpen onClose={vi.fn()} />);
        const input = screen.getByPlaceholderText('Describe your imagination...');
        fireEvent.change(input, { target: { value: prompt } });
        fireEvent.keyDown(input, { key: 'Enter' });
        await screen.findByRole('img', { name: prompt });
        return container.querySelector('button:has(svg.lucide-copy)');
    }

    it('shows success only after the clipboard write resolves', async () => {
        let resolveWrite;
        const write = new Promise(resolve => (resolveWrite = resolve));
        const writeText = vi.fn(() => write);
        const button = await openGallery(writeText);

        fireEvent.click(button);
        expect(writeText).toHaveBeenCalledExactlyOnceWith(imageUrl);
        expect(button.querySelector('svg.lucide-check')).toBeNull();

        await act(async () => resolveWrite());
        expect(button.querySelector('svg.lucide-check')).not.toBeNull();
    });

    it('offers a manual alternative when the browser denies clipboard access', async () => {
        const write = Promise.reject(new DOMException('Blocked', 'NotAllowedError'));
        write.catch(() => {});
        const button = await openGallery(vi.fn(() => write));

        await act(async () => fireEvent.click(button));
        expect(button.querySelector('svg.lucide-check')).toBeNull();
        expect(screen.getByText(/Open the image to copy its URL/)).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Open image' })).toBeTruthy();
    });

    it('clears the copy error after a successful retry', async () => {
        const writeText = vi
            .fn()
            .mockRejectedValueOnce(new DOMException('Blocked', 'NotAllowedError'))
            .mockResolvedValueOnce(undefined);
        const button = await openGallery(writeText);

        await act(async () => fireEvent.click(button));
        expect(screen.getByText(/Open the image to copy its URL/)).toBeTruthy();

        await act(async () => fireEvent.click(button));
        expect(button.querySelector('svg.lucide-check')).not.toBeNull();
        expect(screen.queryByText(/Open the image to copy its URL/)).toBeNull();
    });
});
