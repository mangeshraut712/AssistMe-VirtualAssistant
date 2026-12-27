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
        open(async () => new Response(
            'event: delta\ndata: {"content":"Partial text"}\n\n' +
            'event: error\ndata: {"message":"Translation interrupted"}\n\n'
        ));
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
