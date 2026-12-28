import { startTransition } from 'react';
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
        starts: () => instances.length,
        end: () => instances.at(-1).onend(),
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
    fireEvent.click(screen.getByRole('button', {
        name: /^(Start listening|Stop listening|Stop speaking|Processing question)$/,
    }));
}

describe('AdvancedVoiceMode', () => {
    afterEach(() => {
        uninstallSpeechRecognition();
    });

    describe('pending voice replies', () => {
        beforeEach(() => {
            vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
            vi.spyOn(console, 'error').mockImplementation(() => {});
            Object.defineProperty(navigator, 'mediaDevices', {
                configurable: true,
                value: { getUserMedia: () => new Promise(() => {}) },
            });
            vi.stubGlobal('SpeechSynthesisUtterance', class {
                constructor(text) { this.text = text; }
            });
            vi.stubGlobal('speechSynthesis', {
                cancel: vi.fn(),
                speak: vi.fn(utterance => queueMicrotask(() => utterance.onend?.())),
            });
        });

        afterEach(() => {
            delete navigator.mediaDevices;
            vi.restoreAllMocks();
            vi.unstubAllGlobals();
            vi.useRealTimers();
        });

        it.each(['mute', 'early mute', 'keyboard', 'orb', 'clear', 'close', 'finish', 'finish then clear'])('handles %s during Premium playback', async action => {
            const recognition = installSpeechRecognition();
            const source = { connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
            const socket = { readyState: 1, close: vi.fn() };
            vi.stubGlobal('confirm', () => true);
            vi.stubGlobal('AudioContext', class {
                createBuffer() { return { getChannelData: () => new Float32Array(1) }; }
                createBufferSource() { return source; }
                createGain() { return { gain: {}, connect: vi.fn() }; }
                createDynamicsCompressor() {
                    return { threshold: {}, knee: {}, ratio: {}, attack: {}, release: {}, connect: vi.fn() };
                }
                close() { this.state = 'closed'; }
            });
            vi.stubGlobal('WebSocket', class {
                static OPEN = 1;
                constructor() { return socket; }
            });
            vi.stubGlobal('fetch', vi.fn()
                .mockResolvedValueOnce({ ok: true, json: async () => ({ available: true }) })
                .mockResolvedValueOnce({ ok: true, json: async () => ({ apiKey: 'fixture' }) }));
            const view = render(<AdvancedVoiceMode isOpen onClose={vi.fn()} />);
            clickOrb();
            act(() => recognition.emitFinal('premium question'));
            await act(async () => { await vi.advanceTimersByTimeAsync(2500); });
            const serverContent = {
                modelTurn: { parts: [{ inlineData: { data: 'AAA=' } }] },
                turnComplete: true,
            };
            let playback;
            act(() => {
                const receive = () => { playback = socket.onmessage({ data: JSON.stringify({ serverContent }) }); };
                if (action === 'early mute') startTransition(receive);
                else receive();
                if (action === 'early mute') {
                    // The socket started playback before React committed the new status.
                    expect(source.start).toHaveBeenCalledTimes(1);
                    fireEvent.click(screen.getByRole('button', { name: 'Mute' }));
                }
            });
            expect(source.start).toHaveBeenCalledTimes(1);
            if (action === 'mute') {
                fireEvent.click(screen.getByRole('button', { name: 'Mute' }));
            } else if (action === 'keyboard') {
                fireEvent.keyDown(window, { key: 'm', ctrlKey: true });
            } else if (action === 'orb') {
                fireEvent.click(screen.getByRole('button', { name: 'Stop speaking' }));
            } else if (action === 'clear') {
                fireEvent.click(screen.getByRole('button', { name: 'Clear conversation' }));
            } else if (action === 'close') {
                view.rerender(<AdvancedVoiceMode isOpen={false} onClose={vi.fn()} />);
            } else if (action.startsWith('finish')) {
                act(() => {
                    source.onended();
                    if (action === 'finish') return;
                    // Abort before the playback promise resumes.
                    fireEvent.click(screen.getByRole('button', { name: 'Clear conversation' }));
                });
            }
            expect(source.stop).toHaveBeenCalledTimes(action.startsWith('finish') ? 0 : 1);
            await act(async () => { await playback; });
            expect(socket.close).toHaveBeenCalledTimes(1);
            if (action === 'orb') {
                const before = recognition.starts();
                clickOrb();
                expect(recognition.starts()).toBe(before + 1);
            }
        });

        it.each(['clear', 'close', 'socket', 'fallback'])(
            'handles %s during a Premium turn without reviving a discarded request',
            async action => {
                const recognition = installSpeechRecognition();
                vi.stubGlobal('confirm', () => true);
                let finish;
                const request = vi.fn(() => new Promise(resolve => { finish = resolve; }));
                const socket = { readyState: 1, close: vi.fn() };
                if (action === 'socket') {
                    vi.stubGlobal('WebSocket', class {
                        static OPEN = 1;
                        constructor() { return socket; }
                    });
                    request.mockResolvedValueOnce({ ok: true, json: async () => ({ available: true }) });
                    request.mockResolvedValueOnce({ ok: true, json: async () => ({ apiKey: 'fixture' }) });
                }
                vi.stubGlobal('fetch', request);
                const view = render(<AdvancedVoiceMode isOpen onClose={vi.fn()} />);
                clickOrb();
                act(() => recognition.emitFinal('premium question'));
                await act(async () => { await vi.advanceTimersByTimeAsync(2500); });
                expect(request.mock.calls[0][0]).toContain('/api/gemini/status');

                if (action === 'close') view.rerender(<AdvancedVoiceMode isOpen={false} onClose={vi.fn()} />);
                else if (action !== 'fallback') {
                    fireEvent.click(screen.getByRole('button', { name: 'Clear conversation' }));
                }
                await act(async () => {
                    if (action === 'socket') socket.onerror?.();
                    else finish({ ok: true, json: async () => ({ available: false }) });
                });
                if (action === 'fallback') {
                    expect(request).toHaveBeenCalledTimes(2);
                    await act(async () => {
                        finish({ ok: true, json: async () => ({ response: 'fallback result' }) });
                    });
                    expect(screen.getByText('fallback result')).toBeTruthy();
                    return;
                }
                expect(request).toHaveBeenCalledTimes(action === 'socket' ? 2 : 1);
                if (action === 'socket') expect(socket.close).toHaveBeenCalledTimes(1);
                else expect(request.mock.calls[0][1].signal.aborted).toBe(true);
                expect(window.speechSynthesis.speak).not.toHaveBeenCalled();
            }
        );

        it('does not retry or restart listening after clearing a rejected request', async () => {
            const recognition = installSpeechRecognition();
            let reject;
            const request = vi.fn(() => new Promise((_, fail) => { reject = fail; }));
            vi.stubGlobal('fetch', request);
            render(<AdvancedVoiceMode isOpen onClose={vi.fn()} />);
            fireEvent.click(screen.getByText('Switch to Standard'));
            clickOrb();
            act(() => recognition.emitFinal('first question'));
            await act(async () => { await vi.advanceTimersByTimeAsync(2500); });

            fireEvent.click(screen.getByRole('button', { name: 'Clear conversation' }));
            await act(async () => {
                reject(new Error('cancelled'));
                await vi.advanceTimersByTimeAsync(600);
            });

            expect(request).toHaveBeenCalledTimes(1);
            expect(screen.getByText('Tap to speak')).toBeTruthy();
            expect(window.speechSynthesis.speak).not.toHaveBeenCalled();
        });

        it('exports a Standard reply with its original mode after upgrading', async () => {
            const recognition = installSpeechRecognition();
            vi.stubGlobal('fetch', vi.fn(async () => ({
                ok: true, json: async () => ({ response: 'standard answer' }),
            })));
            const createObjectURL = vi.fn(() => 'blob:voice');
            vi.stubGlobal('URL', class extends URL {
                static createObjectURL = createObjectURL;
                static revokeObjectURL = vi.fn();
            });
            vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
            render(<AdvancedVoiceMode isOpen onClose={vi.fn()} />);
            fireEvent.click(screen.getByText('Switch to Standard'));
            clickOrb();
            act(() => recognition.emitFinal('test question'));
            await act(async () => { await vi.advanceTimersByTimeAsync(2500); });
            expect(screen.getByText('standard answer')).toBeTruthy();
            fireEvent.click(screen.getByText('Upgrade to Premium'));
            fireEvent.click(screen.getByTitle('Download conversation'));
            const text = await createObjectURL.mock.calls[0][0].text();
            expect(text).toContain('Mode: Standard');
            expect(text).toContain('Assistant: standard answer');
            expect(text).not.toContain('Gemini');
        });

        it.each([
            ['clear', false], ['clear', true], ['mute', false], ['mute', true],
            ['unmute', false], ['unchanged', false],
        ])('honours %s while waiting for a reply (fallback: %s)', async (action, fallback) => {
            const recognition = installSpeechRecognition();
            let finish;
            const request = vi.fn(() => new Promise(resolve => { finish = resolve; }));
            if (fallback) request.mockResolvedValueOnce({ ok: false, status: 503 });
            vi.stubGlobal('fetch', request);

            render(<AdvancedVoiceMode isOpen onClose={vi.fn()} />);
            fireEvent.click(screen.getByText('Switch to Standard'));
            const click = name => fireEvent.click(screen.getByRole('button', { name }));
            if (action === 'unmute') click('Mute');
            clickOrb();
            act(() => recognition.emitFinal('test question'));
            await act(async () => { await vi.advanceTimersByTimeAsync(2500); });
            expect(request).toHaveBeenCalledTimes(fallback ? 2 : 1);
            expect(screen.getByText('test question')).toBeTruthy();

            if (action === 'clear') click('Clear conversation');
            if (action === 'mute') click('Mute');
            if (action === 'unmute') click('Unmute');
            await act(async () => {
                finish({ ok: true, json: async () => ({ response: 'test answer' }) });
            });

            if (action === 'clear') {
                expect(screen.queryByText('test question')).toBeNull();
                expect(screen.queryByText('test answer')).toBeNull();
                expect(request.mock.calls.at(-1)[1].signal.aborted).toBe(true);
            } else {
                expect(screen.getByText('test answer')).toBeTruthy();
            }
            expect(window.speechSynthesis.speak).toHaveBeenCalledTimes(
                action === 'clear' || action === 'mute' ? 0 : 1
            );
        });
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

    it.each(['end', 'new callback'])('keeps listening state in sync after %s', async action => {
        const recognition = installSpeechRecognition();
        const track = { stop: vi.fn() };
        Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: { getUserMedia: async () => ({ getTracks: () => [track] }) },
        });
        vi.stubGlobal('AudioContext', class {
            createAnalyser() { return { frequencyBinCount: 1, getByteFrequencyData() {} }; }
            createMediaStreamSource() { return { connect() {} }; }
            close() { return Promise.resolve(); }
        });
        try {
            const view = render(<AdvancedVoiceMode isOpen onClose={vi.fn()} />);
            await act(async () => clickOrb());
            if (action === 'new callback') {
                const close = vi.fn();
                view.rerender(<AdvancedVoiceMode isOpen onClose={close} />);
                expect(track.stop).not.toHaveBeenCalled();
                fireEvent.keyDown(window, { key: 'Escape' });
                expect(close).toHaveBeenCalledTimes(1);
            }
            act(() => recognition.end());
            expect(track.stop).toHaveBeenCalledTimes(1);
            expect(screen.getByRole('button', { name: 'Start listening' })).toBeTruthy();
            await act(async () => clickOrb());
            expect(recognition.starts()).toBe(2);
        } finally {
            vi.unstubAllGlobals();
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

            expect(contexts[0].analyser.getByteFrequencyData).toHaveBeenCalled();
            await restartListening();
            const live = contexts.at(-1);
            expect(live.analyser.getByteFrequencyData).toHaveBeenCalled();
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
