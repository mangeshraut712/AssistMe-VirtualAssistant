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
