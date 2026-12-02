import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AdvancedVoiceMode from './AdvancedVoiceMode';

function installSpeechRecognition() {
    const instances = [];

    class SpeechRecognition {
        constructor() {
            instances.push(this);
        }

        start() {
            this.onstart?.();
        }

        stop() {
            this.onend?.();
        }
    }

    window.SpeechRecognition = SpeechRecognition;
    window.webkitSpeechRecognition = SpeechRecognition;

    return {
        emitError(error) {
            const recognition = instances.at(-1);
            recognition.onerror?.({ error });
            recognition.onend?.();
        },
    };
}

function uninstallSpeechRecognition() {
    delete window.SpeechRecognition;
    delete window.webkitSpeechRecognition;
}

function clickOrb() {
    const orb = screen
        .getAllByRole('button')
        .find(button => !button.getAttribute('aria-label') && button.textContent.trim() === '');
    fireEvent.click(orb);
}

describe('AdvancedVoiceMode', () => {
    afterEach(() => {
        uninstallSpeechRecognition();
    });

    it('shows a speech recognition error to the user', () => {
        const recognition = installSpeechRecognition();
        render(<AdvancedVoiceMode isOpen onClose={vi.fn()} />);

        clickOrb();
        act(() => {
            recognition.emitError('no-speech');
        });

        expect(screen.getByText('No speech detected. Please try again.')).toBeTruthy();
    });

    it('stops the open microphone before listening again after a speech error', async () => {
        const firstTrack = { stop: vi.fn() };
        const secondTrack = { stop: vi.fn() };
        const streams = [{ getTracks: () => [firstTrack] }, { getTracks: () => [secondTrack] }];
        let call = 0;
        Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: {
                getUserMedia: vi.fn(async () => streams[call++]),
            },
        });

        const recognition = installSpeechRecognition();
        render(<AdvancedVoiceMode isOpen onClose={vi.fn()} />);

        try {
            clickOrb();
            await act(async () => {
                await new Promise(resolve => {
                    setTimeout(resolve, 0);
                });
            });

            act(() => {
                recognition.emitError('no-speech');
            });
            clickOrb();
            await act(async () => {
                await new Promise(resolve => {
                    setTimeout(resolve, 0);
                });
            });

            expect(firstTrack.stop).toHaveBeenCalled();
            expect(secondTrack.stop).not.toHaveBeenCalled();
        } finally {
            delete navigator.mediaDevices;
        }
    });

    it('stays unmounted while closed and opens on an empty session', () => {
        const onClose = vi.fn();
        const { rerender } = render(<AdvancedVoiceMode isOpen={false} onClose={onClose} />);

        expect(screen.queryByText('Gemini Live Voice')).toBeNull();

        rerender(<AdvancedVoiceMode isOpen onClose={onClose} />);

        expect(screen.getByText('Gemini Live Voice')).toBeTruthy();
        expect(screen.getByText(/Tap the orb below to begin/)).toBeTruthy();
    });

    it('clears the session again when the panel is reopened', () => {
        const onClose = vi.fn();
        const { rerender } = render(<AdvancedVoiceMode isOpen onClose={onClose} />);

        rerender(<AdvancedVoiceMode isOpen={false} onClose={onClose} />);
        expect(screen.queryByText('Gemini Live Voice')).toBeNull();

        rerender(<AdvancedVoiceMode isOpen onClose={onClose} />);
        expect(screen.getByText(/Tap the orb below to begin/)).toBeTruthy();
        expect(screen.queryByText('user message')).toBeNull();
    });
});
