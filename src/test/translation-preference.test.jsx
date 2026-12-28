import { fireEvent, render, screen } from '@testing-library/react';
import { Link, MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import GrammarlyQuillbotPanel from '../components/features/GrammarlyQuillbotPanel';
import App from '../App';

afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
});

it.each([
    ['fr', 'French'],
    ['de', 'German'],
    ['hi', 'Hindi'],
    ['es', 'Spanish'],
    ['zh', 'Chinese'],
    ['ja', 'Japanese'],
    ['ko', 'Korean'],
    ['en', 'English'],
])('uses %s for chat and a fresh translation until overridden', async (code, label) => {
    const requests = [];
    vi.stubGlobal(
        'fetch',
        vi.fn(async (_, options) => {
            requests.push(JSON.parse(options.body));
            return new Response('data: {"content":"test reply"}\n\n');
        })
    );
    render(
        <MemoryRouter initialEntries={['/settings']}>
            <Link to="/">Home fixture</Link>
            <Link to="/ai-studio">Studio fixture</Link>
            <Link to="/settings">Settings fixture</Link>
            <App />
        </MemoryRouter>
    );
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: code } });
    fireEvent.click(screen.getByText('Home fixture'));
    fireEvent.change(await screen.findByLabelText('Message'), { target: { value: 'Hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    await screen.findByText('test reply');
    expect(requests[0].preferred_language).toBe(code);
    fireEvent.click(screen.getByText('Studio fixture'));
    fireEvent.click(await screen.findByText('Translator'));
    fireEvent.change(screen.getByPlaceholderText(/Start writing/), { target: { value: 'Hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Translate' }));
    await screen.findByText('test reply');
    expect(requests.at(-1).messages.at(-1).content).toContain('to ' + label + '.');
    const target = screen.getByRole('combobox');
    expect(target.value).toBe(code);
    const override = code === 'ja' ? 'fr' : 'ja';
    fireEvent.change(target, { target: { value: override } });
    fireEvent.click(screen.getByRole('button', { name: 'Translate' }));
    await screen.findByText('test reply');
    expect(requests.at(-1).messages.at(-1).content).toContain(
        override === 'ja' ? 'to Japanese.' : 'to French.'
    );
    fireEvent.click(screen.getByText('Settings fixture'));
    expect((await screen.findByRole('combobox')).value).toBe(code);
});

it('uses the app default for missing or unsupported preferences', () => {
    const panel = language => (
        <GrammarlyQuillbotPanel isOpen onClose={() => {}} preferredLanguage={language} />
    );
    const { rerender } = render(panel());
    fireEvent.click(screen.getByText('Translator'));
    const target = screen.getByLabelText('Target language');
    expect(target.value).toBe('en');
    rerender(panel('hi'));
    expect(target.value).toBe('hi');
    rerender(panel('unsupported'));
    expect(target.value).toBe('en');
    fireEvent.change(target, { target: { value: 'fr' } });
    rerender(panel('ja'));
    expect(target.value).toBe('fr');
});
