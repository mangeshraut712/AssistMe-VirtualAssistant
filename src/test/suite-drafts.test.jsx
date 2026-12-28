import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import UnifiedToolsPanel from '../components/features/UnifiedToolsPanel';

afterEach(() => vi.unstubAllGlobals());

const click = text => fireEvent.click(screen.getAllByText(text)[0]);
const type = (input, value) => fireEvent.change(input, { target: { value } });

async function openIndian() {
    click('Indian AI Suite');
    await screen.findByText('Overview');
    click('Translate');
    return screen.findByPlaceholderText(/Enter text here/);
}

async function openWriting() {
    click('Writing Studio');
    return screen.findByPlaceholderText(/Start writing/);
}

it('keeps drafts separate and respects Clear draft across suite changes', async () => {
    const request = vi.fn();
    vi.stubGlobal('fetch', request);
    render(<UnifiedToolsPanel isOpen />);
    type(screen.getByPlaceholderText(/Start writing/), 'Garden opens Friday.');
    click('Translator');
    const indian = await openIndian();
    expect(indian.value).toBe('');
    type(indian, 'Good morning');
    expect((await openWriting()).value).toBe('Garden opens Friday.');
    fireEvent.click(screen.getByRole('button', { name: 'Clear draft' }));
    expect((await openIndian()).value).toBe('Good morning');
    expect((await openWriting()).value).toBe('');
    expect(request).not.toHaveBeenCalled();
});

it('discards drafts when the studio closes', async () => {
    const view = render(<UnifiedToolsPanel isOpen />);
    type(screen.getByPlaceholderText(/Start writing/), 'Temporary');
    await openIndian();
    view.rerender(<UnifiedToolsPanel isOpen={false} />);
    view.rerender(<UnifiedToolsPanel isOpen />);
    expect((await openWriting()).value).toBe('');
});

it('cancels translation and ignores a clipboard read that finishes after leaving', async () => {
    let allow;
    vi.stubGlobal('navigator', {
        clipboard: {
            readText: () =>
                new Promise(resolve => {
                    allow = resolve;
                }),
        },
    });
    const request = vi.fn(
        (_, { signal }) =>
            new Promise((resolve, reject) => {
                signal.addEventListener('abort', () => reject(signal.reason));
            })
    );
    vi.stubGlobal('fetch', request);
    render(<UnifiedToolsPanel isOpen />);
    type(screen.getByPlaceholderText(/Start writing/), 'Original draft');
    click('Translator');
    click('Translate');
    click('Paste');
    await openIndian();
    expect(request.mock.calls[0][1].signal.aborted).toBe(true);
    allow('Late paste');
    expect((await openWriting()).value).toBe('Original draft');
    expect(screen.queryByRole('alert')).toBeNull();
});

it('ignores a pending paste during the Writing Studio exit animation', async () => {
    let finish;
    vi.stubGlobal('navigator', {
        clipboard: {
            readText: () =>
                new Promise(resolve => {
                    finish = resolve;
                }),
        },
    });
    render(<UnifiedToolsPanel isOpen />);
    type(screen.getByPlaceholderText(/Start writing/), 'Original draft');
    click('Paste');
    click('Indian AI Suite');
    expect(screen.getByPlaceholderText(/Start writing/)).toBeTruthy();
    finish('Late paste');
    await screen.findByText('Overview');
    expect((await openWriting()).value).toBe('Original draft');
});

it.each([false, true])(
    'rechecks the draft when an exit is reversed before paste resolves (edited %s)',
    async edited => {
        let finish;
        const pending = new Promise(resolve => {
            finish = resolve;
        });
        vi.stubGlobal('navigator', { clipboard: { readText: () => pending } });
        render(<UnifiedToolsPanel isOpen />);
        const input = screen.getByPlaceholderText(/Start writing/);
        type(input, 'Original draft');
        click('Paste');
        click('Indian AI Suite');
        click('Writing Studio');
        expect(screen.getByPlaceholderText(/Start writing/)).toBe(input);
        if (edited) type(input, 'New draft');
        await act(async () => finish('Pasted text'));
        expect(input.value).toBe(edited ? 'New draft' : 'Pasted text');
    }
);
