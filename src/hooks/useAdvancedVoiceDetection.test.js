import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAdvancedVoiceDetection } from './useAdvancedVoiceDetection';

vi.mock('@/config/voice-detection.config', async () => {
    const actual = await vi.importActual('@/config/voice-detection.config');
    return {
        ...actual,
        VOICE_CONFIG: {
            ...actual.VOICE_CONFIG,
            pushToTalk: {
                ...actual.VOICE_CONFIG.pushToTalk,
                muteWhileSpeaking: true,
            },
        },
    };
});

describe('useAdvancedVoiceDetection auto-mute', () => {
    it('follows assistant speech only while auto-mute is on', () => {
        const { result, rerender } = renderHook(
            ({ isSpeaking, muteMode }) => useAdvancedVoiceDetection({ isSpeaking, muteMode }),
            { initialProps: { isSpeaking: true, muteMode: 'auto' } }
        );

        expect(result.current.isMuted).toBe(true);

        act(() => {
            result.current.toggleMute();
        });
        expect(result.current.isMuted).toBe(false);

        rerender({ isSpeaking: false, muteMode: 'auto' });
        expect(result.current.isMuted).toBe(false);

        rerender({ isSpeaking: true, muteMode: 'auto' });
        expect(result.current.isMuted).toBe(true);
    });

    it('keeps a manual mute choice when the assistant starts speaking', () => {
        const { result, rerender } = renderHook(
            ({ isSpeaking }) => useAdvancedVoiceDetection({ isSpeaking, muteMode: 'manual' }),
            { initialProps: { isSpeaking: false } }
        );

        expect(result.current.isMuted).toBe(false);

        act(() => {
            result.current.forceMute(true);
        });
        rerender({ isSpeaking: true });

        expect(result.current.isMuted).toBe(true);
    });
});

describe('useAdvancedVoiceDetection microphone lifecycle', () => {
    const installBrowserMocks = () => {
        const track = { stop: vi.fn() };
        const stream = { getTracks: () => [track] };
        const instances = [];
        const close = vi.fn().mockResolvedValue(undefined);
        const cancelFrame = vi.fn();

        class FakeRecognition {
            constructor() {
                this.start = vi.fn();
                this.stop = vi.fn();
                instances.push(this);
            }
        }
        class FakeAudioContext {
            createAnalyser() {
                return { fftSize: 0, getFloatTimeDomainData: vi.fn() };
            }
            createMediaStreamSource() {
                return { connect: vi.fn() };
            }
            close() {
                return close();
            }
        }

        vi.stubGlobal('SpeechRecognition', FakeRecognition);
        vi.stubGlobal('AudioContext', FakeAudioContext);
        vi.stubGlobal('requestAnimationFrame', () => 0);
        vi.stubGlobal('cancelAnimationFrame', cancelFrame);
        Object.defineProperty(navigator, 'mediaDevices', {
            value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
            configurable: true,
        });
        return { track, instances, close, cancelFrame };
    };

    afterEach(() => {
        vi.unstubAllGlobals();
        delete navigator.mediaDevices;
    });

    it('keeps the microphone and listening state when recognition starts', async () => {
        const { track, instances } = installBrowserMocks();
        const { result } = renderHook(() => useAdvancedVoiceDetection({}));

        await act(async () => {
            await result.current.start();
        });
        act(() => {
            instances[0].onstart();
        });

        expect(result.current.isListening).toBe(true);
        expect(track.stop).not.toHaveBeenCalled();
    });

    it('releases the microphone when the component unmounts', async () => {
        const { track, instances } = installBrowserMocks();
        const { result, unmount } = renderHook(() => useAdvancedVoiceDetection({}));

        await act(async () => {
            await result.current.start();
        });
        act(() => {
            instances[0].onstart();
        });
        unmount();

        expect(track.stop).toHaveBeenCalledTimes(1);
        expect(instances[0].stop).toHaveBeenCalledTimes(1);
    });

    it('releases the microphone when recognition ends on its own', async () => {
        const { track, instances } = installBrowserMocks();
        const { result } = renderHook(() => useAdvancedVoiceDetection({}));

        await act(async () => {
            await result.current.start();
        });
        act(() => {
            instances[0].onstart();
        });
        act(() => {
            instances[0].onend();
        });

        expect(result.current.isListening).toBe(false);
        expect(track.stop).toHaveBeenCalledTimes(1);
    });

    it('stops the previous stream when listening is started again', async () => {
        const { track, instances } = installBrowserMocks();
        const secondTrack = { stop: vi.fn() };
        navigator.mediaDevices.getUserMedia
            .mockResolvedValueOnce({ getTracks: () => [track] })
            .mockResolvedValueOnce({ getTracks: () => [secondTrack] });
        const { result } = renderHook(() => useAdvancedVoiceDetection({}));

        await act(async () => {
            await result.current.start();
        });
        act(() => {
            instances[0].onstart();
        });
        act(() => {
            instances[0].onend();
        });
        await act(async () => {
            await result.current.start();
        });

        expect(track.stop).toHaveBeenCalledTimes(1);
        expect(secondTrack.stop).not.toHaveBeenCalled();
    });

    it('keeps the microphone through a no-speech auto-restart', async () => {
        vi.useFakeTimers();
        try {
            const { track, instances } = installBrowserMocks();
            const { result } = renderHook(() => useAdvancedVoiceDetection({}));

            await act(async () => {
                await result.current.start();
            });
            act(() => {
                instances[0].onstart();
            });
            act(() => {
                instances[0].onerror({ error: 'no-speech' });
                instances[0].onend();
            });
            act(() => {
                vi.advanceTimersByTime(500);
            });

            expect(instances[0].start).toHaveBeenCalledTimes(2);
            expect(track.stop).not.toHaveBeenCalled();
        } finally {
            vi.useRealTimers();
        }
    });

    it.each([
        ['Stop', 'queued'],
        ['unmount', 'queued'],
        ['Stop', 'late'],
        ['unmount', 'late'],
    ])('blocks a restart after %s with a %s no-speech error', async (action, timing) => {
        vi.useFakeTimers();
        try {
            const { track, instances } = installBrowserMocks();
            const { result, unmount } = renderHook(() => useAdvancedVoiceDetection({}));
            await act(async () => {
                await result.current.start();
            });
            const [recognition] = instances;
            const noSpeech = () => recognition.onerror({ error: 'no-speech' });
            act(() => {
                recognition.onstart();
                if (timing === 'queued') noSpeech();
                recognition.onend();
            });

            if (action === 'unmount') {
                unmount();
            } else {
                act(() => result.current.stop());
            }
            act(() => {
                if (timing === 'late') noSpeech();
                vi.advanceTimersByTime(500);
            });

            expect(recognition.start).toHaveBeenCalledTimes(1);
            expect(track.stop).toHaveBeenCalledTimes(1);

            if (action === 'Stop' && timing === 'late') {
                await act(async () => {
                    await result.current.start();
                });
                const replacement = instances[1];
                act(() => {
                    replacement.onstart();
                    replacement.onerror({ error: 'no-speech' });
                    replacement.onend();
                    vi.advanceTimersByTime(500);
                });
                expect(replacement.start).toHaveBeenCalledTimes(2);
            }
        } finally {
            vi.useRealTimers();
        }
    });

    it('releases audio resources if the queued restart throws', async () => {
        vi.useFakeTimers();
        try {
            const { track, instances, close, cancelFrame } = installBrowserMocks();
            vi.stubGlobal('requestAnimationFrame', () => 1);
            const { result } = renderHook(() => useAdvancedVoiceDetection({}));
            await act(async () => {
                await result.current.start();
            });
            const [recognition] = instances;
            recognition.start.mockImplementationOnce(() => {
                throw new Error('restart failed');
            });
            act(() => {
                recognition.onstart();
                recognition.onerror({ error: 'no-speech' });
                recognition.onend();
            });
            expect(track.stop).not.toHaveBeenCalled();
            act(() => vi.advanceTimersByTime(500));

            expect(recognition.start).toHaveBeenCalledTimes(2);
            expect(result.current.isListening).toBe(false);
            expect(track.stop).toHaveBeenCalledTimes(1);
            expect(close).toHaveBeenCalledTimes(1);
            expect(cancelFrame).toHaveBeenCalledWith(1);
        } finally {
            vi.useRealTimers();
        }
    });

    it('ignores a late onend from a replaced recognizer', async () => {
        const { track, instances } = installBrowserMocks();
        const secondTrack = { stop: vi.fn() };
        navigator.mediaDevices.getUserMedia
            .mockResolvedValueOnce({ getTracks: () => [track] })
            .mockResolvedValueOnce({ getTracks: () => [secondTrack] });
        const { result } = renderHook(() => useAdvancedVoiceDetection({}));

        await act(async () => {
            await result.current.start();
        });
        act(() => {
            instances[0].onstart();
        });
        act(() => {
            instances[0].onend();
        });
        await act(async () => {
            await result.current.start();
        });
        act(() => {
            instances[1].onstart();
        });
        act(() => {
            instances[0].onend();
        });

        expect(instances).toHaveLength(2);
        expect(secondTrack.stop).not.toHaveBeenCalled();
    });

    it('keeps the replacement session listening when a replaced recognizer ends late', async () => {
        const { track, instances } = installBrowserMocks();
        navigator.mediaDevices.getUserMedia.mockResolvedValue({ getTracks: () => [track] });
        const onFinalTranscript = vi.fn();
        const { result } = renderHook(() => useAdvancedVoiceDetection({ onFinalTranscript }));

        await act(async () => {
            await result.current.start();
        });
        act(() => {
            instances[0].onstart();
        });
        act(() => {
            instances[0].onend();
        });
        await act(async () => {
            await result.current.start();
        });
        act(() => {
            instances[1].onstart();
        });
        expect(result.current.isListening).toBe(true);

        act(() => {
            instances[0].onend();
        });

        expect(result.current.isListening).toBe(true);
        expect(onFinalTranscript).not.toHaveBeenCalled();
    });

    it('does not let a pending restart block the replacement session cleanup', async () => {
        vi.useFakeTimers();
        try {
            const { track, instances } = installBrowserMocks();
            const secondTrack = { stop: vi.fn() };
            navigator.mediaDevices.getUserMedia
                .mockResolvedValueOnce({ getTracks: () => [track] })
                .mockResolvedValueOnce({ getTracks: () => [secondTrack] });
            const { result } = renderHook(() => useAdvancedVoiceDetection({}));

            await act(async () => {
                await result.current.start();
            });
            act(() => {
                instances[0].onstart();
            });
            act(() => {
                instances[0].onerror({ error: 'no-speech' });
                instances[0].onend();
            });
            await act(async () => {
                await result.current.start();
            });
            act(() => {
                instances[1].onstart();
            });
            act(() => {
                instances[1].onend();
            });
            act(() => {
                vi.advanceTimersByTime(500);
            });

            expect(secondTrack.stop).toHaveBeenCalledTimes(1);
        } finally {
            vi.useRealTimers();
        }
    });
});
