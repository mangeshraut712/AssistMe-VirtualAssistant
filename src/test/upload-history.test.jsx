import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import App from '../App';

function Back() {
    const navigate = useNavigate();
    return <button onClick={() => navigate(-1)}>History back</button>;
}

afterEach(() => vi.unstubAllGlobals());

it.each(['Clear All', 'Remove demo.txt'])(
    'does not restore a file after %s and Back',
    async action => {
        const request = vi.fn();
        vi.stubGlobal('fetch', request);
        render(
            <MemoryRouter>
                <App />
                <Back />
            </MemoryRouter>
        );
        const select = name => {
            const file = new File(['sample'], name, { type: 'text/plain' });
            fireEvent.change(document.querySelector('input[type=file]'), {
                target: { files: [file] },
            });
        };
        select('demo.txt');
        await screen.findByText('demo.txt');
        fireEvent.click(screen.getByRole('button', { name: action }));
        expect(screen.queryByText('demo.txt')).toBeNull();
        fireEvent.click(screen.getByLabelText('Close file upload'));
        expect(screen.queryByText('File Upload & Analysis')).toBeNull();
        fireEvent.click(screen.getByText('History back'));
        await screen.findByText('File Upload & Analysis');
        expect(screen.queryByText('demo.txt')).toBeNull();

        fireEvent.click(screen.getByLabelText('Close file upload'));
        select('fresh.txt');
        expect(await screen.findByText('fresh.txt')).toBeTruthy();
        expect(screen.queryByText('demo.txt')).toBeNull();
        expect(request).not.toHaveBeenCalled();
    }
);
