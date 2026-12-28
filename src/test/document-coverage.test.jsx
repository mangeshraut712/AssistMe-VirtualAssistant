import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import FileUploadPanel from '../components/features/FileUploadPanel';

afterEach(() => vi.unstubAllGlobals());

it.each([
    [{ included: 30000, total: 30001 }, true],
    [{ included: 30000, total: 30000 }, false],
    [undefined, false],
])('shows partial coverage only when text was omitted (%j)', async (coverage, partial) => {
    const data = { description: 'Summary', coverage };
    vi.stubGlobal(
        'fetch',
        vi.fn(async () => Response.json(data))
    );
    const file = new File(['sample'], 'notes.txt', { type: 'text/plain' });
    render(<FileUploadPanel isOpen initialFiles={[file]} />);
    fireEvent.click(await screen.findByText('Process 1 File'));
    expect(await screen.findByText('Summary')).toBeTruthy();
    const notice = screen.queryByText(/only the first 30000 of 30001 characters/i);
    expect(Boolean(notice)).toBe(partial);
});
