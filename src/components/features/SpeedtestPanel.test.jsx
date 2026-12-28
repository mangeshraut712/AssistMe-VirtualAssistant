import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SpeedtestPanel from './SpeedtestPanel';

vi.mock('recharts', () => {
    const Passthrough = ({ children }) => children ?? null;
    return {
        ResponsiveContainer: Passthrough,
        AreaChart: Passthrough,
        Area: () => null,
        RadarChart: Passthrough,
        PolarGrid: () => null,
        PolarAngleAxis: () => null,
        PolarRadiusAxis: () => null,
        Radar: () => null,
    };
});

describe('SpeedtestPanel', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.stubGlobal(
            'fetch',
            vi.fn(async url => {
                if (String(url).includes('ipapi.co')) {
                    return {
                        json: async () => ({
                            ip: '203.0.113.10',
                            city: 'Philadelphia',
                            org: 'Test ISP',
                            country_name: 'United States',
                            asn: 'AS1',
                        }),
                    };
                }
                return { ok: true, json: async () => ({}) };
            })
        );
    });

    it('shows history saved from an earlier session when the panel opens', () => {
        localStorage.setItem(
            'speedtest_v8',
            JSON.stringify([
                {
                    id: 1,
                    date: '2026-01-15T12:00:00.000Z',
                    down: 123.4,
                    up: 45.6,
                    ping: 12,
                    grade: 'A+',
                },
            ])
        );

        render(<SpeedtestPanel isOpen onClose={vi.fn()} />);

        expect(screen.getByText('Speedtest Ultra')).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Close speed test' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: /view all/i })).toBeNull();
        expect(screen.getByText('123.4')).toBeTruthy();
        expect(screen.getByText('45.6')).toBeTruthy();
        expect(screen.getByText('A+')).toBeTruthy();
    });

    it('hides View All when exactly three saved runs fit', () => {
        const runs = [1, 2, 3].map(id => ({
            id, date: '2026-01-15T12:00:00.000Z', down: id, up: 20, ping: 12, grade: 'A',
        }));
        localStorage.setItem('speedtest_v8', JSON.stringify(runs));
        render(<SpeedtestPanel isOpen onClose={vi.fn()} />);
        expect(screen.getAllByRole('row')).toHaveLength(4);
        expect(screen.queryByRole('button', { name: /view all/i })).toBeNull();
    });

    it('expands all saved runs and restores the compact view on reopen', () => {
        const history = Array.from({ length: 100 }, (_, id) => ({
            id,
            date: '2026-01-15T12:00:00.000Z',
            down: 1000 - id,
            up: 40,
            ping: 12,
            grade: 'A',
        }));
        localStorage.setItem('speedtest_v8', JSON.stringify(history));
        const view = render(<SpeedtestPanel isOpen onClose={vi.fn()} />);
        const toggle = screen.getByRole('button', { name: /view all/i });
        expect(screen.getAllByRole('row')).toHaveLength(4);
        fireEvent.click(toggle);
        expect(screen.getAllByRole('row')).toHaveLength(101);
        expect(screen.getByText('901')).toBeTruthy();
        expect(toggle.getAttribute('aria-expanded')).toBe('true');
        fireEvent.click(screen.getByRole('button', { name: /show less/i }));
        expect(screen.getAllByRole('row')).toHaveLength(4);
        expect(toggle.getAttribute('aria-expanded')).toBe('false');

        fireEvent.click(toggle);
        view.rerender(<SpeedtestPanel isOpen={false} onClose={vi.fn()} />);
        view.rerender(<SpeedtestPanel isOpen onClose={vi.fn()} />);
        expect(screen.getAllByRole('row')).toHaveLength(4);
        expect(localStorage.getItem('speedtest_v8')).toBe(JSON.stringify(history));
    });

    it('skips damaged entries without hiding valid older runs or rewriting storage', () => {
        const runs = [1, 2, 3, 4].map(id => ({
            id, date: '2026-01-15', down: 900 + id, up: 20, ping: 10, grade: 'A',
        }));
        runs.splice(3, 0, null, { ...runs[0], id: 5, down: {} });
        const raw = JSON.stringify(runs);
        localStorage.setItem('speedtest_v8', raw);
        render(<SpeedtestPanel isOpen onClose={vi.fn()} />);
        fireEvent.click(screen.getByRole('button', { name: /view all/i }));
        expect(screen.getAllByRole('row')).toHaveLength(5);
        expect(screen.getByText('904')).toBeTruthy();
        expect(localStorage.getItem('speedtest_v8')).toBe(raw);
    });

    it('reloads history when the panel is opened again', () => {
        const view = render(<SpeedtestPanel isOpen={false} onClose={vi.fn()} />);
        localStorage.setItem(
            'speedtest_v8',
            JSON.stringify([
                {
                    id: 2,
                    date: '2026-02-01T12:00:00.000Z',
                    down: 88,
                    up: 20,
                    ping: 18,
                    grade: 'A',
                },
            ])
        );

        view.rerender(<SpeedtestPanel isOpen onClose={vi.fn()} />);

        expect(screen.getByText('88')).toBeTruthy();
        expect(screen.getByText('A')).toBeTruthy();
    });
});

describe('SpeedtestPanel test run', () => {
    let clock;
    let release;

    const installRun = ({ holdDownload = false, offline = false, lostPings = 0, lastProbe = 0 } = {}) => {
        clock = 0;
        let pingCount = 0;
        let loaded = 0;
        release = () => {};
        vi.stubGlobal('performance', { now: () => clock });
        vi.stubGlobal(
            'fetch',
            vi.fn(async (url, init) => {
                const href = String(url);
                if (href.includes('ipapi.co')) {
                    return { json: async () => ({ ip: '203.0.113.10', city: 'Test City' }) };
                }
                if (offline) return { ok: false, status: 503 };
                if (href.includes('/api/speedtest/download')) {
                    let sent = false;
                    const gate = holdDownload ? new Promise(resolve => (release = resolve)) : null;
                    return {
                        ok: true,
                        body: {
                            getReader: () => ({
                                read: async () => {
                                    if (gate) await gate;
                                    if (sent) return { done: true };
                                    sent = true;
                                    clock += 2000;
                                    return { done: false, value: new Uint8Array(26214400) };
                                },
                            }),
                        },
                    };
                }
                if (href.includes('/api/speedtest/ping') && init?.method === 'HEAD' && ++loaded === 2 && lastProbe) {
                    if (lastProbe === Infinity) {
                        return new Promise(resolve => {
                            init.signal.addEventListener('abort', () => resolve({ ok: false }), { once: true });
                        });
                    }
                    await new Promise(resolve => setTimeout(resolve, lastProbe));
                    clock += lastProbe;
                    return { ok: true };
                }
                if (href.includes('/api/speedtest/ping') && init?.method !== 'HEAD') {
                    if (pingCount < lostPings) {
                        pingCount += 1;
                        return { ok: false, status: 503 };
                    }
                    clock += pingCount++ % 2 === 0 ? 10 : 30;
                    return { ok: true, json: async () => ({}) };
                }
                return { ok: true, json: async () => ({}) };
            })
        );
        class FakeXhr {
            constructor() {
                this.upload = {};
                this.status = offline ? 503 : 200;
            }
            open() {}
            abort() {
                this.onabort?.();
            }
            send() {
                clock += 8000;
                this.upload.onprogress?.({
                    lengthComputable: true,
                    loaded: 10485760,
                    total: 10485760,
                });
                this.onload?.();
            }
        }
        vi.stubGlobal('XMLHttpRequest', FakeXhr);
    };

    const flush = () => act(() => vi.advanceTimersByTimeAsync(5000));

    beforeEach(() => {
        localStorage.clear();
        vi.useFakeTimers({
            toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
        });
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('keeps saved runs visible when the new result exceeds storage quota', async () => {
        installRun();
        const raw = JSON.stringify([{ id: 1, date: '2026-01-15', down: 901, up: 20, ping: 10, grade: 'A' }]);
        localStorage.setItem('speedtest_v8', raw);
        render(<SpeedtestPanel isOpen onClose={vi.fn()} />);
        const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new DOMException('Storage full', 'QuotaExceededError');
        });
        try {
            fireEvent.click(screen.getByText('START'));
            await flush();
            expect(write).toHaveBeenCalledWith('speedtest_v8', expect.any(String));
            expect(screen.getByText('901')).toBeTruthy();
            expect(screen.getByText(/could not be saved/i)).toBeTruthy();
            expect(localStorage.getItem('speedtest_v8')).toBe(raw);
        } finally {
            write.mockRestore();
        }
        fireEvent.click(screen.getByText('RETEST'));
        expect(screen.queryByText(/could not be saved/i)).toBeNull();
        await flush();
        expect(JSON.parse(localStorage.getItem('speedtest_v8'))).toHaveLength(2);
    });

    it('saves the speeds, ping and jitter measured during the run', async () => {
        installRun();
        render(<SpeedtestPanel isOpen onClose={vi.fn()} />);

        fireEvent.click(screen.getByText('START'));
        await flush();

        const [saved] = JSON.parse(localStorage.getItem('speedtest_v8'));
        expect(saved.down).toBeCloseTo(104.9, 1);
        expect(saved.up).toBeCloseTo(10.5, 1);
        expect(saved.ping).toBe(20);
        expect(saved.jitter).toBe(20);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('does not infer gaming or call quality from missing latency', async () => {
        installRun({ lostPings: 20 });
        render(<SpeedtestPanel isOpen onClose={vi.fn()} />);
        fireEvent.click(screen.getByText('START'));
        await flush();
        expect(screen.queryByText('Crystal Clear')).toBeNull();
        expect(screen.queryByText('E-Sports Ready')).toBeNull();
        expect(screen.queryByText('STABLE')).toBeNull();
        expect(screen.getByText('Latency unavailable')).toBeTruthy();
    });

    it('includes a late upload probe before saving the grade', async () => {
        installRun({ lastProbe: 200 });
        render(<SpeedtestPanel isOpen onClose={vi.fn()} />);
        fireEvent.click(screen.getByText('START'));
        await flush();
        const [saved] = JSON.parse(localStorage.getItem('speedtest_v8'));
        expect(saved.grade).toBe('D');
        expect(vi.getTimerCount()).toBe(0);
    });

    it('finishes without guessing a grade when the upload probe stalls', async () => {
        installRun({ lastProbe: Infinity });
        render(<SpeedtestPanel isOpen onClose={vi.fn()} />);
        fireEvent.click(screen.getByText('START'));
        await flush();
        const [saved] = JSON.parse(localStorage.getItem('speedtest_v8'));
        expect(saved.grade).toBe('-');
        expect(saved.up).toBeCloseTo(10.5, 1);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('cancels outstanding probes when stopped during finalization', async () => {
        installRun({ lastProbe: Infinity });
        render(<SpeedtestPanel isOpen onClose={vi.fn()} />);
        fireEvent.click(screen.getByText('START'));
        await act(() => vi.advanceTimersByTimeAsync(1300));
        const signal = fetch.mock.calls.at(-1)[1].signal;
        expect(signal.aborted).toBe(false);
        fireEvent.click(screen.getByText('STOP'));
        await act(() => vi.advanceTimersByTimeAsync(0));
        expect(signal.aborted).toBe(true);
        expect(vi.getTimerCount()).toBe(0);
        expect(localStorage.getItem('speedtest_v8')).toBeNull();
    });

    it('centers the idle median between the two middle samples', async () => {
        installRun();
        render(<SpeedtestPanel isOpen onClose={vi.fn()} />);
        fireEvent.click(screen.getByText('START'));
        await flush();
        const marker = screen.getByRole('img', { name: 'Idle Latency median: 20.0 ms' });
        expect(marker.style.left).toBe('10%');
    });

    it('reports failed latency probes and labels the local analysis honestly', async () => {
        installRun({ lostPings: 2 });
        render(<SpeedtestPanel isOpen onClose={vi.fn()} />);
        fireEvent.click(screen.getByText('START'));
        await flush();
        const [saved] = JSON.parse(localStorage.getItem('speedtest_v8'));
        expect(saved.loss).toBe(10);
        expect(screen.getByText('Rule-based analysis')).toBeTruthy();
    });

    it('does not save a result when the server rejects every phase', async () => {
        installRun({ offline: true });
        render(<SpeedtestPanel isOpen onClose={vi.fn()} />);
        fireEvent.click(screen.getByText('START'));
        await flush();
        expect(localStorage.getItem('speedtest_v8')).toBeNull();
        expect(screen.getByRole('alert').textContent).toContain('No measurements');
        expect(screen.getByText('START')).toBeTruthy();
    });

    it('does not save a result when the run is stopped', async () => {
        installRun({ holdDownload: true });
        render(<SpeedtestPanel isOpen onClose={vi.fn()} />);

        fireEvent.click(screen.getByText('START'));
        await flush();
        fireEvent.click(screen.getByText('STOP'));
        release();
        await flush();

        expect(localStorage.getItem('speedtest_v8')).toBeNull();
        expect(screen.getByText('START')).toBeTruthy();
    });

    it('does not reopen showing a live run after the panel was closed mid-run', async () => {
        installRun({ holdDownload: true });
        const view = render(<SpeedtestPanel isOpen onClose={vi.fn()} />);

        fireEvent.click(screen.getByText('START'));
        await flush();
        expect(screen.getByText('STOP')).toBeTruthy();

        view.rerender(<SpeedtestPanel isOpen={false} onClose={vi.fn()} />);
        release();
        await flush();
        view.rerender(<SpeedtestPanel isOpen onClose={vi.fn()} />);

        expect(screen.getByText('START')).toBeTruthy();
        expect(screen.queryByText('STOP')).toBeNull();
    });
});
