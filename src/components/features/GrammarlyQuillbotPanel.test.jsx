import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createApiClient } from '@/lib/apiClient';
import GrammarlyQuillbotPanel from './GrammarlyQuillbotPanel';

vi.mock('@/lib/apiClient', () => ({ createApiClient: vi.fn() }));

const renderPanel = () => render(<GrammarlyQuillbotPanel isOpen onClose={vi.fn()} />);

const button = name => screen.getByRole('button', { name });

describe('GrammarlyQuillbotPanel', () => {
    it('renders nothing while closed', () => {
        const { container } = render(<GrammarlyQuillbotPanel isOpen={false} onClose={vi.fn()} />);
        expect(container.innerHTML).toBe('');
    });

    it.each([false, true])(
        'keeps the active tool while a request is pending (fails: %s)',
        async fails => {
            let finish;
            vi.mocked(createApiClient).mockReturnValue({
                streamChat: vi.fn(
                    ({ onDelta }) =>
                        new Promise((resolve, reject) => {
                            finish = () => {
                                if (fails) reject(new Error('Request failed'));
                                else {
                                    onDelta('The revised text.');
                                    resolve(undefined);
                                }
                            };
                        })
                ),
            });
            renderPanel();
            fireEvent.change(screen.getByPlaceholderText('Start writing or paste text here...'), {
                target: { value: 'Some original text.' },
            });
            fireEvent.click(button('Rewrite'));

            const translator = button('Translator');
            fireEvent.click(translator);
            expect(screen.queryByRole('button', { name: 'Translate' })).toBeNull();
            expect(translator.disabled).toBe(true);

            await act(async () => finish());
            expect(
                screen.getByText(fails ? 'Error: Request failed' : 'The revised text.')
            ).toBeTruthy();
            expect(translator.disabled).toBe(false);
            fireEvent.click(translator);
            expect(button('Translate')).toBeTruthy();
            expect(
                screen.queryByText(fails ? 'Error: Request failed' : 'The revised text.')
            ).toBeNull();
        }
    );

    it('resets the writing mode when the tool changes', () => {
        renderPanel();

        fireEvent.click(button('Creative'));
        expect(button('Creative').className).toContain('bg-indigo-600');

        fireEvent.click(button('Grammar Checker'));
        expect(screen.queryByRole('button', { name: 'Creative' })).toBeNull();

        fireEvent.click(button('Paraphraser'));
        expect(button('Standard').className).toContain('bg-indigo-600');
        expect(button('Creative').className).not.toContain('bg-indigo-600');

        fireEvent.click(button('Creative'));
        fireEvent.click(button('Summarizer'));
        expect(button('Paragraph').className).toContain('bg-indigo-600');
        expect(screen.queryByRole('button', { name: 'Creative' })).toBeNull();
    });
});
