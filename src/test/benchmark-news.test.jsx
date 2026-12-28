import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it } from 'vitest';
import BenchmarkPage from '../pages/BenchmarkPage';

it('opens the selected news as a named dialog and returns focus on Escape', async () => {
    render(
        <MemoryRouter>
            <BenchmarkPage />
        </MemoryRouter>
    );
    const title = /OpenAI expands GPT-4o/;
    const article = screen.getByRole('button', { name: title });
    article.focus();
    fireEvent.click(article);
    const dialog = screen.getByRole('dialog', { name: title });
    const close = within(dialog).getByRole('button', { name: 'Close' });
    await waitFor(() => expect(document.activeElement).toBe(close));
    fireEvent.keyDown(close, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(article));
});
