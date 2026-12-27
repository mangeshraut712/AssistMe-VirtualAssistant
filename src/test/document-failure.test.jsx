import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import FileUploadPanel from '../components/features/FileUploadPanel';

afterEach(() => vi.unstubAllGlobals());

it('explains unsupported Word files and still processes the rest of the batch', async () => {
    const request = vi.fn(async () => Response.json({ description: 'Summary' }));
    vi.stubGlobal('fetch', request);
    const files = [
        new File(['word'], 'brief.DOCX'),
        new File(['word'], 'old.doc', { type: 'application/msword' }),
        new File(['notes'], 'notes.txt', { type: 'text/plain' }),
    ];
    render(<FileUploadPanel isOpen initialFiles={files} />);
    fireEvent.click(await screen.findByText('Process 3 Files'));
    await screen.findByText('Processing Results');
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][1].body.get('file').name).toBe('notes.txt');
    expect(screen.getAllByText(/export.*PDF or plain text/i)).toHaveLength(2);
    expect(screen.getByText('Summary')).toBeTruthy();
});
