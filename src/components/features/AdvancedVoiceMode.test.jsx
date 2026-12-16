import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdvancedVoiceMode, { cleanResponseText } from './AdvancedVoiceMode';

// jsdom does not implement the browser scrolling API used by the transcript.
const originalScrollIntoView = window.HTMLElement.prototype.scrollIntoView;
beforeEach(() => {
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
    window.HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
});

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
        emitFinal(transcript) {
            const recognition = instances.at(-1);
            const result = [{ transcript, confidence: 1 }];
            result.isFinal = true;
            recognition.onresult?.({ resultIndex: 0, results: [result] });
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

    it('releases a microphone granted after voice mode closes', async () => {
        installSpeechRecognition();
        const track = { stop: vi.fn() };
        let grant;
        const pending = new Promise(resolve => { grant = resolve; });
        Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: { getUserMedia: () => pending },
        });
        try {
            const view = render(<AdvancedVoiceMode isOpen onClose={vi.fn()} />);
            clickOrb();
            view.unmount();
            await act(async () => grant({ getTracks: () => [track] }));
            expect(track.stop).toHaveBeenCalledTimes(1);
        } finally {
            delete navigator.mediaDevices;
        }
    });

    it('ignores a final transcript and errors delivered after stopping', () => {
        const recognition = installSpeechRecognition();
        render(<AdvancedVoiceMode isOpen onClose={vi.fn()} />);
        clickOrb();
        clickOrb();
        const timeout = vi.spyOn(window, 'setTimeout');
        try {
            act(() => {
                recognition.emitFinal('please do not send this');
                recognition.emitError('no-speech');
            });
            expect(timeout).not.toHaveBeenCalledWith(expect.any(Function), 2500);
            expect(screen.queryByText('No speech detected. Please try again.')).toBeNull();
        } finally {
            timeout.mockRestore();
        }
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

    it('does not sample a closed visualizer after listening restarts', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        const frames = [];
        let nextFrame = 1;
        vi.stubGlobal('requestAnimationFrame', callback => {
            const id = nextFrame;
            nextFrame += 1;
            frames.push({ id, callback });
            return id;
        });
        vi.stubGlobal('cancelAnimationFrame', id => {
            const index = frames.findIndex(frame => frame.id === id);
            if (index !== -1) frames.splice(index, 1);
        });

        const contexts = [];
        class MockAudioContext {
            constructor() {
                this.state = 'running';
                this.analyser = {
                    fftSize: 0,
                    frequencyBinCount: 4,
                    getByteFrequencyData: vi.fn(bins => {
                        if (this.state === 'closed') {
                            throw new Error('InvalidStateError');
                        }
                        bins.fill(0);
                    }),
                };
                contexts.push(this);
            }

            createAnalyser() {
                return this.analyser;
            }

            createMediaStreamSource() {
                return { connect() {} };
            }

            close() {
                this.state = 'closed';
                return Promise.resolve();
            }
        }
        vi.stubGlobal('AudioContext', MockAudioContext);
        vi.stubGlobal('webkitAudioContext', MockAudioContext);
        Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: {
                getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop() {} }] })),
            },
        });
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => {
                throw new Error('offline');
            })
        );

        const recognition = installSpeechRecognition();
        Element.prototype.scrollIntoView = () => {};
        render(<AdvancedVoiceMode isOpen onClose={vi.fn()} />);

        const restartListening = async () => {
            act(() => {
                recognition.emitFinal('hello');
            });
            await act(async () => {
                await vi.advanceTimersByTimeAsync(2500);
            });
            await act(async () => {
                await vi.advanceTimersByTimeAsync(500);
            });
        };

        try {
            clickOrb();
            await act(async () => {
                await Promise.resolve();
                await Promise.resolve();
            });

            await restartListening();
            const live = contexts.find(
                context => context.analyser.getByteFrequencyData.mock.calls.length > 0
            );
            expect(live).toBeTruthy();
            const pending = frames.map(frame => frame.callback);
            pending.forEach(callback => callback());
            const samples = live.analyser.getByteFrequencyData.mock.calls.length;

            await restartListening();
            pending.forEach(callback => callback());

            expect(live.state).toBe('closed');
            expect(live.analyser.getByteFrequencyData).toHaveBeenCalledTimes(samples);
        } finally {
            vi.useRealTimers();
            vi.unstubAllGlobals();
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

describe('cleanResponseText', () => {
    it('keeps a reply that only says "let me know"', () => {
        expect(cleanResponseText('Sure! Let me know if you need anything else.')).toBe(
            'Sure! Let me know if you need anything else.'
        );
    });

    it('still drops model thinking and extracts the quoted answer', () => {
        expect(cleanResponseText('Let me craft a friendly reply.')).toBe('');
        expect(
            cleanResponseText('I\'ve settled on a response: "I\'m doing great, thanks for asking!"')
        ).toBe("I'm doing great, thanks for asking!");
    });
});
