import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { copyToClipboard } from '@/lib/utils';
import CopyOutput from './CopyOutput';

vi.mock('@/lib/utils', () => ({ copyToClipboard: vi.fn() }));

describe('CopyOutput', () => {
    it('explains a denied copy and lets the reader retry', async () => {
        copyToClipboard.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
        render(<CopyOutput text="revised" />);
        fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
        await screen.findByText('Copy failed. Select the text to copy it manually.');
        fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
        await screen.findByText('Copied');
        expect(copyToClipboard).toHaveBeenCalledWith('revised');
    });

    it('ignores a late clipboard result after the output changes', async () => {
        let finish;
        copyToClipboard.mockReturnValueOnce(
            new Promise(resolve => {
                finish = resolve;
            })
        );
        const view = render(<CopyOutput text="first" />);
        fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
        view.rerender(<CopyOutput text="second" />);
        await act(async () => finish(true));
        expect(screen.queryByText('Copied')).toBeNull();
        expect(screen.getByRole('button', { name: 'Copy' }).disabled).toBe(false);
    });

    it('keeps focus and manual-copy feedback as a response streams', async () => {
        copyToClipboard.mockResolvedValueOnce(false);
        const view = render(<CopyOutput text="first" />);
        const button = screen.getByRole('button', { name: 'Copy' });
        button.focus();
        fireEvent.click(button);
        await screen.findByText('Copy failed. Select the text to copy it manually.');
        view.rerender(<CopyOutput text="first chunk" />);
        expect(document.activeElement).toBe(button);
        expect(screen.getByText('Copy failed. Select the text to copy it manually.')).toBeTruthy();
    });

    it('ignores an already queued reset from an earlier successful copy', async () => {
        const timer = vi.spyOn(globalThis, 'setTimeout');
        try {
            copyToClipboard.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
            const view = render(<CopyOutput text="first" />);
            const button = screen.getByRole('button', { name: 'Copy' });
            fireEvent.click(button);
            await screen.findByText('Copied');
            // The label can render before the effect schedules its reset.
            const reset = await waitFor(() => {
                const scheduled = timer.mock.calls.find(([, delay]) => delay === 1500);
                expect(scheduled?.[0]).toBeTypeOf('function');
                return scheduled[0];
            });
            view.rerender(<CopyOutput text="second" />);
            fireEvent.click(button);
            await screen.findByText('Copy failed. Select the text to copy it manually.');
            act(() => reset());
            expect(screen.getByRole('status').textContent).toContain('Copy failed');
        } finally {
            timer.mockRestore();
        }
    });
});
