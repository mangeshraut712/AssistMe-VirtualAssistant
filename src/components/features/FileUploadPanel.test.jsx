import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import FileUploadPanel from './FileUploadPanel';

describe('FileUploadPanel', () => {
    it('keeps files chosen in chat and reports the HTTP error instead of an empty result', async () => {
        const onFileProcess = vi.fn();
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => ({
                ok: false,
                status: 400,
                json: async () => ({ detail: 'Unsupported file type' }),
            }))
        );

        const file = new File(['hello'], 'notes.txt', { type: 'text/plain' });
        render(
            <FileUploadPanel
                isOpen
                onClose={vi.fn()}
                initialFiles={[file]}
                onFileProcess={onFileProcess}
            />
        );

        expect(screen.getByText('notes.txt')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Process 1 File' }));

        expect(await screen.findByText('Unsupported file type')).toBeTruthy();
        expect(onFileProcess).toHaveBeenCalledWith([
            expect.objectContaining({
                fileName: 'notes.txt',
                success: false,
                error: 'Unsupported file type',
            }),
        ]);
    });

    it('clears the picker without losing the selected files', () => {
        const { container } = render(<FileUploadPanel isOpen onClose={vi.fn()} />);
        const input = container.querySelector('input[type="file"]');
        const resetPicker = vi.spyOn(input, 'value', 'set');
        const files = [
            new File(['hello'], 'notes.txt', { type: 'text/plain' }),
            new File(['world'], 'second.txt', { type: 'text/plain' }),
        ];

        fireEvent.change(input, { target: { files } });

        expect(resetPicker).toHaveBeenCalledWith('');
        expect(screen.getByText('notes.txt')).toBeTruthy();
        expect(screen.getByText('second.txt')).toBeTruthy();
    });

    it('keeps the selected batch stable while processing', async () => {
        const queued = new File(['first'], 'first.txt', { type: 'text/plain' });
        const extra = new File(['extra'], 'extra.txt', { type: 'text/plain' });
        const onFileProcess = vi.fn();
        let finish;
        const pending = new Promise(resolve => { finish = resolve; });
        const fetchMock = vi.fn(() => pending);
        vi.stubGlobal('fetch', fetchMock);
        try {
            render(<FileUploadPanel isOpen onClose={vi.fn()} onFileProcess={onFileProcess}
                initialFiles={[queued]} />);
            fireEvent.click(screen.getByRole('button', { name: 'Process 1 File' }));
            const clear = screen.getByRole('button', { name: 'Clear All' });
            const remove = screen.getByRole('button', { name: 'Remove first.txt' });
            const picker = screen.getByRole('button', { name: 'Upload files' });
            fireEvent.click(clear);
            fireEvent.click(remove);
            fireEvent.drop(picker, { dataTransfer: { files: [extra] } });

            expect(screen.queryByRole('button', { name: 'Remove first.txt' })).toBeTruthy();
            expect(screen.queryByText('extra.txt')).toBeNull();
            expect(clear.disabled).toBe(true);
            expect(remove.disabled).toBe(true);
            expect(picker.getAttribute('aria-disabled')).toBe('true');
            expect(screen.getByRole('heading', { name: 'Selected Files (1)' })).toBeTruthy();
            expect(fetchMock).toHaveBeenCalledTimes(1);
            expect(fetchMock.mock.calls[0][1].body.get('file').name).toBe('first.txt');

            finish({ ok: true, json: async () => ({ description: 'First file processed' }) });
            expect(await screen.findByText('First file processed')).toBeTruthy();
            expect(onFileProcess).toHaveBeenCalledOnce();
            expect(clear.disabled).toBe(false);
            expect(remove.disabled).toBe(false);
            expect(picker.getAttribute('aria-disabled')).toBe('false');
            fireEvent.drop(picker, { dataTransfer: { files: [extra] } });
            expect(screen.getByRole('heading', { name: 'Selected Files (2)' })).toBeTruthy();
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('rejects a file over the upload limit before calling the server', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
        const huge = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'big.txt', {
            type: 'text/plain',
        });
        render(<FileUploadPanel isOpen onClose={vi.fn()} initialFiles={[huge]} />);

        fireEvent.click(screen.getByRole('button', { name: 'Process 1 File' }));
        expect(await screen.findByText('File exceeds the 10 MB limit')).toBeTruthy();
        expect(fetchMock).not.toHaveBeenCalled();
    });
});
