import { act, fireEvent, render, screen } from '@testing-library/react';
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
});
