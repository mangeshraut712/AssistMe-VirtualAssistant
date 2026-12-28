import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GrokipediaPanel from './GrokipediaPanel';

describe('GrokipediaPanel', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it('submits only after composition is complete', async () => {
        const request = vi.fn(() => Promise.reject(new Error('offline')));
        vi.stubGlobal('fetch', request);
        vi.spyOn(console, 'error').mockImplementation(() => {});
        render(<GrokipediaPanel isOpen onClose={vi.fn()} />);
        const input = screen.getByPlaceholderText('Search anything...');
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

    it('shows saved searches loaded during the initial render', () => {
        localStorage.setItem(
            'grokipedia-history-v3',
            JSON.stringify(['quantum computing', 'drexel'])
        );
        render(<GrokipediaPanel isOpen onClose={vi.fn()} />);

        fireEvent.focus(screen.getByPlaceholderText('Search anything...'));

        expect(screen.getByText('quantum computing')).toBeTruthy();
        expect(screen.getByText('drexel')).toBeTruthy();
    });

    it('ignores unreadable history instead of crashing', () => {
        localStorage.setItem('grokipedia-history-v3', '{not-json');
        render(<GrokipediaPanel isOpen onClose={vi.fn()} />);

        expect(screen.getByPlaceholderText('Search anything...')).toBeTruthy();
        fireEvent.focus(screen.getByPlaceholderText('Search anything...'));
        expect(screen.queryByText('Recent Searches')).toBeNull();
    });

    it('still runs the search when localStorage writes are blocked', async () => {
        const fetchMock = vi.fn(() => Promise.reject(new Error('offline')));
        vi.stubGlobal('fetch', fetchMock);
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new DOMException('denied', 'SecurityError');
        });
        render(<GrokipediaPanel isOpen onClose={vi.fn()} />);

        const input = screen.getByPlaceholderText('Search anything...');
        fireEvent.change(input, { target: { value: 'Mars' } });
        fireEvent.keyDown(input, { key: 'Enter' });

        await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    });
});
