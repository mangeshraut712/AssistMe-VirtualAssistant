import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import BenchmarkPage from '../pages/BenchmarkPage';

vi.mock('recharts', async importOriginal => {
    const charts = await importOriginal();
    const { cloneElement } = await import('react');
    return {
        ...charts,
        ResponsiveContainer: ({ children }) => cloneElement(children, { width: 544, height: 320 }),
    };
});

it('gives each open model its own radar axis, including both Llama variants', async () => {
    render(
        <MemoryRouter>
            <BenchmarkPage />
        </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open Weights' }));
    const panel = screen.getByText('Model Capabilities Comparison').parentElement;
    await waitFor(() => {
        const labels = panel.querySelectorAll('.recharts-polar-angle-axis-tick');
        expect(Array.from(labels, label => label.textContent)).toEqual([
            'Llama 3.1 405B',
            'Llama 3.3 70B',
            'Gemma 2 27B',
        ]);
    });
});
