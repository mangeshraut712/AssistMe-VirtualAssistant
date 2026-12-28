import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AI4BharatPanel from '@/components/features/AI4BharatPanel';
import GrammarlyQuillbotPanel from '@/components/features/GrammarlyQuillbotPanel';

afterEach(() => vi.unstubAllGlobals());

const reply = (content, response = content) =>
    new Response(
        (content ? 'event: delta\ndata: ' + JSON.stringify({ content }) + '\n\n' : '') +
            'event: done\ndata: ' +
            JSON.stringify({ response }) +
            '\n\n'
    );

describe.each([
    ['Writing Studio', GrammarlyQuillbotPanel, 'Translator', 'Translate', 'fr'],
    ['AI4Bharat', AI4BharatPanel, 'Translate', 'Translate Now', 'mr'],
])('%s translation', (_, Panel, tab, action, target) => {
    const button = name => screen.getAllByRole('button', { name })[0];
    function open(fetch) {
        vi.stubGlobal('fetch', fetch);
        render(<Panel isOpen onClose={vi.fn()} />);
        fireEvent.click(button(tab));
        fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Hello' } });
    }

    it.each(['edit', 'clear', 'after', 'late error'])(
        'does not show previous text after %s',
        async step => {
            let finish, fail;
            open(
                () =>
                    new Promise((resolve, reject) => {
                        finish = resolve;
                        fail = reject;
                    })
            );
            fireEvent.click(button(action));
            if (step === 'after') await act(async () => finish(reply('Old answer')));
            const input = screen.getByRole('textbox');
            if (step === 'clear') fireEvent.click(button('Clear draft'));
            else fireEvent.change(input, { target: { value: 'New draft' } });
            if (step === 'late error') {
                await act(async () => fail(new Error('Old translation failed')));
            } else if (step !== 'after') {
                await act(async () => finish(reply('Old answer')));
            }
            expect(input.value).toBe(step === 'clear' ? '' : 'New draft');
            expect(screen.queryByText('Old answer')).toBeNull();
            expect(screen.queryByRole('alert')).toBeNull();
            expect(screen.queryByRole('button', { name: 'Copy' })).toBeNull();
        }
    );

    it.each(['old first', 'old last', 'rejected first', 'rejected last'])(
        'keeps a newer request current with %s',
        async order => {
            const requests = [];
            const signals = [];
            open((_, options) => {
                signals.push(options.signal);
                return new Promise((resolve, reject) => requests.push({ resolve, reject }));
            });
            fireEvent.click(button(action));
            fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Second' } });
            fireEvent.click(button(action));
            expect(requests.length).toBe(2);
            expect(signals[0].aborted).toBe(true);
            expect(signals[1].aborted).toBe(false);
            const settleOld = () =>
                act(async () => {
                    if (order.startsWith('rejected')) {
                        requests[0].reject(new DOMException('Cancelled', 'AbortError'));
                    } else requests[0].resolve(reply('Old'));
                });
            if (order.endsWith('first')) {
                await settleOld();
                expect(screen.queryByRole('alert')).toBeNull();
                expect(screen.getAllByRole('combobox').every(x => x.disabled)).toBe(true);
            }
            await act(async () => requests[1].resolve(reply('New')));
            if (order.endsWith('last')) await settleOld();
            expect(screen.queryByRole('alert')).toBeNull();
            expect(screen.getByText('New')).toBeTruthy();
            expect(screen.queryByText('Old')).toBeNull();
            expect(button('Copy')).toBeTruthy();
        }
    );
    it('locks languages until the response arrives and clears the previous translation on change', async () => {
        let finish;
        open(
            () =>
                new Promise(resolve => {
                    finish = resolve;
                })
        );
        fireEvent.click(button(action));
        const languages = screen.getAllByRole('combobox');
        expect(languages.every(select => select.disabled)).toBe(true);
        await act(async () => finish(reply('First result')));
        expect(button('Copy')).toBeTruthy();
        expect(languages.every(select => !select.disabled)).toBe(true);
        fireEvent.change(languages.at(-1), { target: { value: target } });
        expect(screen.queryByText('First result')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Copy' })).toBeNull();
    });
    it('keeps partial results and stream errors out of Copy', async () => {
        open(
            async () =>
                new Response(
                    'event: delta\ndata: {"content":"Partial text"}\n\n' +
                        'event: error\ndata: {"message":"Translation interrupted"}\n\n'
                )
        );
        await act(async () => fireEvent.click(button(action)));
        expect(screen.getByRole('alert').textContent).toMatch(/Translation interrupted/);
        expect(screen.queryByText('Partial text')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Copy' })).toBeNull();
    });

    it.each(['', '   '])('explains an empty stream (%j) and allows retry', async content => {
        open(
            vi
                .fn()
                .mockResolvedValueOnce(reply(content))
                .mockResolvedValueOnce(reply('', 'Retry result'))
        );
        await act(async () => fireEvent.click(button(action)));
        expect(screen.getByRole('alert').textContent).toMatch(/try again/i);
        expect(screen.queryByRole('button', { name: 'Copy' })).toBeNull();
        await act(async () => fireEvent.click(button(action)));
        expect(screen.getByText('Retry result')).toBeTruthy();
        expect(screen.queryByRole('alert')).toBeNull();
        expect(button('Copy')).toBeTruthy();
    });
});

it('clears a completed translation when the source language changes', async () => {
    vi.stubGlobal('fetch', async () => reply('Translated result'));
    render(<AI4BharatPanel isOpen onClose={vi.fn()} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Translate' })[0]);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Hello' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Translate Now' })));
    expect(screen.getByText('Translated result')).toBeTruthy();
    fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: 'ta' } });
    expect(screen.queryByText('Translated result')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Copy' })).toBeNull();
});

it('discards a pending translation when a paste replaces the draft', async () => {
    let finish;
    vi.stubGlobal(
        'fetch',
        () =>
            new Promise(resolve => {
                finish = resolve;
            })
    );
    vi.stubGlobal('navigator', { clipboard: { readText: async () => 'Pasted text' } });
    render(<GrammarlyQuillbotPanel isOpen onClose={vi.fn()} />);
    const click = name => fireEvent.click(screen.getByRole('button', { name }));
    click('Translator');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Original' } });
    click('Translate');
    await act(async () => click('Paste'));
    await act(async () => finish(reply('', 'Old answer')));
    expect(screen.getByRole('textbox').value).toBe('Pasted text');
    expect(screen.queryByText('Old answer')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Copy' })).toBeNull();
});

it.each(['Pasted text', ''])(
    'keeps the answer paired with its source during clipboard delay (%s)',
    async text => {
        let finish, paste;
        vi.stubGlobal(
            'fetch',
            () =>
                new Promise(resolve => {
                    finish = resolve;
                })
        );
        vi.stubGlobal('navigator', {
            clipboard: {
                readText: () =>
                    new Promise(resolve => {
                        paste = resolve;
                    }),
            },
        });
        render(<GrammarlyQuillbotPanel isOpen onClose={vi.fn()} />);
        const click = name => fireEvent.click(screen.getByRole('button', { name }));
        click('Translator');
        const input = screen.getByRole('textbox');
        fireEvent.change(input, { target: { value: 'Original' } });
        click('Translate');
        click('Paste');
        await act(async () => finish(reply('Original answer')));
        expect(input.value).toBe('Original');
        expect(screen.getByText('Original answer')).toBeTruthy();
        await act(async () => paste(text));
        expect(input.value).toBe(text || 'Original');
        expect(Boolean(screen.queryByText('Original answer'))).toBe(!text);
        expect(Boolean(screen.queryByRole('button', { name: 'Copy' }))).toBe(!text);
    }
);
