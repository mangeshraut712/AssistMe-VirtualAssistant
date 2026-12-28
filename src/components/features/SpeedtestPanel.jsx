import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    X,
    Play,
    Activity,
    Monitor,
    Gamepad2,
    Video,
    Globe,
    ArrowDown,
    Brain,
    MapPin,
    Download as DownloadIcon,
    Upload as UploadIcon,
    Layers,
    AlertTriangle,
    FileDown,
    Target,
    Waves,
    Zap as ZapIcon,
    Sparkles,
    Bot,
} from 'lucide-react';
import {
    AreaChart,
    Area,
    ResponsiveContainer,
    RadarChart,
    PolarGrid,
    PolarAngleAxis,
    PolarRadiusAxis,
    Radar,
} from 'recharts';
import { cn } from '@/lib/utils';

// ============================================================================
// SPEEDTEST ULTRA PRO 2025 - ULTIMATE EDITION
// Features: Real Latency, TCP-Simulated Curves, Advanced Analytics
// ============================================================================

// --- Advanced Engine Utilities ---

// Simulates TCP Slow Start and Congestion Avoidance for realistic curves

// Storage
const RECENT_TEST_LIMIT = 3;
const HISTORY_KEY = 'speedtest_v8';
const isScalar = value => typeof value === 'string' || Number.isFinite(value);

const readHistory = () => {
    const rows = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
    if (!Array.isArray(rows)) return null;
    return rows.filter(row =>
        row && isScalar(row.id) && isScalar(row.date) && isScalar(row.down) && isScalar(row.up) &&
        (row.loss === 100 || isScalar(row.ping)) && (row.grade == null || isScalar(row.grade))
    );
};

const getHistory = () => {
    try {
        return readHistory() ?? [];
    } catch {
        return [];
    }
};

const saveTest = result => {
    try {
        const saved = readHistory();
        if (!saved) return null;
        const next = [result, ...saved].slice(0, 100);
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
        return next;
    } catch {
        return null;
    }
};

const createAnalysisRef = () => crypto.randomUUID().replaceAll('-', '').slice(0, 10);

const _getPingGrade = ping => {
    if (ping <= 20) return 'A+';
    if (ping <= 50) return 'A';
    if (ping <= 100) return 'B';
    if (ping <= 150) return 'C';
    return 'D';
};

const getConnectionQuality = (download, upload, ping) => {
    const avgSpeed = (download + upload) / 2;
    if (avgSpeed >= 100 && ping <= 20) {
        return { quality: 'Excellent', color: 'text-emerald-500', icon: '🚀' };
    }
    if (avgSpeed >= 50 && ping <= 50) {
        return { quality: 'Great', color: 'text-green-500', icon: '⭐' };
    }
    if (avgSpeed >= 25 && ping <= 100) {
        return { quality: 'Good', color: 'text-yellow-500', icon: '👍' };
    }
    if (avgSpeed >= 10) return { quality: 'Fair', color: 'text-orange-500', icon: '⚠️' };
    return { quality: 'Poor', color: 'text-red-500', icon: '❌' };
};

const getStatusMessage = status => {
    switch (status) {
        case 'pinging':
            return '📡 Measuring latency...';
        case 'download':
            return '⬇️ Testing download speed...';
        case 'upload':
            return '⬆️ Testing upload speed...';
        case 'complete':
            return '✅ Test complete!';
        default:
            return 'Ready to test your connection';
    }
};

// Components
const GlassCard = ({ children, className, glow, active }) => (
    <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        whileHover={{ scale: 1.002, transition: { duration: 0.2 } }}
        className={cn(
            'bg-white/95 dark:bg-neutral-900/95 backdrop-blur-2xl rounded-2xl border border-neutral-200/50 dark:border-neutral-800/50 shadow-lg transition-all duration-300',
            glow && active && 'ring-2 ring-purple-500/30 shadow-purple-500/20',
            className
        )}
    >
        {children}
    </motion.div>
);

const GradeBadge = ({ grade, size = 'md' }) => {
    const colors = {
        'A+': 'bg-linear-to-br from-emerald-400 to-green-600 shadow-emerald-500/30',
        A: 'bg-linear-to-br from-green-400 to-teal-600 shadow-green-500/30',
        B: 'bg-linear-to-br from-yellow-400 to-amber-600 shadow-amber-500/30',
        C: 'bg-linear-to-br from-orange-400 to-red-500 shadow-orange-500/30',
        D: 'bg-linear-to-br from-red-500 to-rose-600 shadow-red-500/30',
        F: 'bg-linear-to-br from-gray-600 to-gray-800 shadow-gray-500/30',
        '-': 'bg-neutral-200 dark:bg-neutral-800 text-neutral-400',
    };
    const sizes = { sm: 'w-8 h-8 text-xs', md: 'w-12 h-12 text-lg', lg: 'w-16 h-16 text-2xl' };

    return (
        <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className={cn(
                'rounded-2xl flex items-center justify-center font-bold text-white shadow-lg',
                colors[grade] || colors['-'],
                sizes[size]
            )}
        >
            {grade}
        </motion.div>
    );
};

const SpeedGauge = ({ value, maxValue = 200, color, label, status }) => {
    const radius = 80;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (Math.min(value, maxValue) / maxValue) * circumference * 0.75; // 75% circle

    return (
        <div className="relative flex flex-col items-center justify-center">
            <svg className="w-48 h-48 rotate-[-225deg]" viewBox="0 0 200 200">
                {/* Background Track */}
                <circle
                    cx="100"
                    cy="100"
                    r={radius}
                    fill="transparent"
                    stroke="currentColor"
                    strokeWidth="12"
                    strokeDasharray={`${circumference * 0.75} ${circumference * 0.25}`}
                    className="text-neutral-100 dark:text-neutral-800"
                />
                {/* Progress Glow */}
                <motion.circle
                    cx="100"
                    cy="100"
                    r={radius}
                    fill="transparent"
                    stroke={color}
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    animate={{ strokeDashoffset: offset }}
                    transition={{ type: 'spring', stiffness: 50, damping: 15 }}
                    className="drop-shadow-[0_0_8px_rgba(0,0,0,0.2)]"
                    style={{ filter: `drop-shadow(0 0 4px ${color}88)` }}
                />
                {/* Needle */}
                <motion.line
                    x1="100"
                    y1="100"
                    x2="100"
                    y2="35"
                    stroke={color}
                    strokeWidth="3"
                    strokeLinecap="round"
                    animate={{ rotate: (Math.min(value, maxValue) / maxValue) * 270 }}
                    style={{ originX: '100px', originY: '100px' }}
                    className="drop-shadow-xs"
                />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center rotate-0">
                <motion.span
                    key={status}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="text-4xl sm:text-5xl font-black tracking-tighter tabular-nums text-neutral-900 dark:text-white"
                >
                    {Math.round(value)}
                </motion.span>
                <span className="text-xs font-bold text-neutral-400 uppercase tracking-widest -mt-1">
                    {label}
                </span>
            </div>
        </div>
    );
};

const SpeedChart = ({ data, color }) => (
    <div className="relative h-[80px] sm:h-[100px] w-full">
        <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data}>
                <defs>
                    <linearGradient id={`g-${color}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={color} stopOpacity={0.3} />
                        <stop offset="100%" stopColor={color} stopOpacity={0.0} />
                    </linearGradient>
                </defs>
                <Area
                    type="monotone"
                    dataKey="val"
                    stroke={color}
                    strokeWidth={2}
                    fill={`url(#g-${color})`}
                    isAnimationActive={false}
                />
            </AreaChart>
        </ResponsiveContainer>
    </div>
);

const BoxPlot = ({ label, count, min, max, median, q1, q3, color }) => {
    const scale = v => Math.min(100, (v / 200) * 100);
    return (
        <div className="space-y-2">
            <div className="flex justify-between items-end">
                <span className="text-sm font-medium text-neutral-600 dark:text-neutral-400">
                    {label}
                </span>
                <span className="text-[10px] font-mono text-neutral-400">{count} samples</span>
            </div>
            <div className="relative h-10 bg-neutral-100/50 dark:bg-neutral-800/50 rounded-xl overflow-hidden border border-neutral-200/50 dark:border-neutral-800/50">
                {/* Range Bar */}
                {max > 0 && (
                    <>
                        <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${scale(q3 - q1)}%` }}
                            className="absolute top-1/2 -translate-y-1/2 h-6 rounded-md z-10"
                            style={{ left: `${scale(q1)}%`, backgroundColor: `${color}44` }}
                        />
                        <div
                            className="absolute top-1/2 -translate-y-1/2 h-0.5 rounded-full z-0 opacity-50"
                            style={{
                                left: `${scale(min)}%`,
                                width: `${scale(max - min)}%`,
                                backgroundColor: color,
                            }}
                        />
                        <div
                            className="absolute top-1/2 -translate-y-1/2 w-0.5 h-6 rounded-full z-20 bg-neutral-900 dark:bg-white"
                            role="img"
                            aria-label={`${label} median: ${median.toFixed(1)} ms`}
                            style={{ left: `${scale(median)}%` }}
                        />
                        {/* Whiskers */}
                        <div
                            className="absolute top-1/2 -translate-y-1/2 w-0.5 h-3 bg-neutral-400"
                            style={{ left: `${scale(min)}%` }}
                        />
                        <div
                            className="absolute top-1/2 -translate-y-1/2 w-0.5 h-3 bg-neutral-400"
                            style={{ left: `${scale(max)}%` }}
                        />
                    </>
                )}
            </div>
            <div className="flex justify-between text-[10px] text-neutral-300 font-mono px-1">
                <span>0ms</span>
                <span>100ms</span>
                <span>200ms+</span>
            </div>
        </div>
    );
};

const MetricCard = ({ icon: Icon, label, value, unit, subtext, color, trend }) => (
    <GlassCard className="p-2.5 sm:p-3 md:p-3 flex flex-col justify-between h-20 sm:h-22 md:h-24 relative overflow-hidden group">
        <div
            className={cn(
                'absolute right-0 top-0 p-14 sm:p-16 rounded-full blur-3xl opacity-5 group-hover:opacity-10 transition-opacity',
                color.replace('text-', 'bg-')
            )}
        />
        <div className="flex justify-between items-start z-10">
            <div className="flex items-center gap-1.5">
                <div
                    className={cn(
                        'p-1 sm:p-1.5 rounded-md bg-neutral-100 dark:bg-neutral-800',
                        color
                    )}
                >
                    <Icon className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                </div>
                <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wide text-neutral-600 dark:text-neutral-400">
                    {label}
                </span>
            </div>
            {trend && (
                <span
                    className={cn(
                        'text-[9px] font-bold px-1 py-0.5 rounded-full',
                        trend > 0 ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                    )}
                >
                    {trend > 0 ? '+' : ''}
                    {trend}%
                </span>
            )}
        </div>
        <div className="z-10 mt-auto">
            <div className="flex items-baseline gap-1">
                <span className="text-xl sm:text-2xl md:text-2xl font-bold tracking-tight text-neutral-900 dark:text-white truncate">
                    {value}
                </span>
                <span className="text-xs sm:text-sm font-bold text-neutral-500">{unit}</span>
            </div>
            {subtext && (
                <div className="text-[10px] sm:text-[11px] text-neutral-500 mt-0.5 font-medium truncate">
                    {subtext}
                </div>
            )}
        </div>
    </GlassCard>
);

const SpeedtestPanel = ({ isOpen, onClose, backendUrl }) => {
    // --- State Management ---
    const [testError, setTestError] = useState('');
    const [status, setStatus] = useState('idle'); // idle, pinging, download, upload, complete

    const [progress, setProgress] = useState(0);

    // Core Metrics
    const [metrics, setMetrics] = useState({
        down: 0,
        downPeak: 0,
        up: 0,
        upPeak: 0,
        ping: 0,
        pingMin: 999,
        pingMax: 0,
        jitter: 0,
        loss: 0,
    });

    // Advanced Metrics
    const [bufferbloat, setBufferbloat] = useState({ grade: '-', color: 'text-neutral-500' });
    const [geoInfo, setGeoInfo] = useState({
        ip: 'Detecting...',
        city: '...',
        isp: '...',
        country: '...',
        ipv: 'IPv4',
        asn: '...',
        lat: null,
        lon: null,
    });
    const [serverInfo] = useState({ city: 'Optimant', country: 'Global', dist: 0 });

    // Visualization Data
    const [downloadChart, setDownloadChart] = useState(new Array(40).fill({ val: 0 }));
    const [uploadChart, setUploadChart] = useState(new Array(40).fill({ val: 0 }));
    const [latencyData, setLatencyData] = useState({ unloaded: [], download: [], upload: [] });
    const [history, setHistory] = useState(getHistory);
    const [saveFailed, setSaveFailed] = useState(false);
    const [historyExpanded, setHistoryExpanded] = useState(false);
    const [historyOpen, setHistoryOpen] = useState(isOpen);
    const [aiAnalysis, setAiAnalysis] = useState(null);
    const [isGeneratingAI, setIsGeneratingAI] = useState(false);

    // Refs
    const probeController = useRef(null);
    const stopRef = useRef(false);
    const runRef = useRef(0);

    // --- Initialization ---
    useEffect(() => {
        if (isOpen) {
            const start = performance.now();
            fetch(window.location.href, { method: 'HEAD', cache: 'no-store' })
                .then(() => {
                    const realPing = Math.round(performance.now() - start);
                    setMetrics(prev => ({
                        ...prev,
                        ping: realPing,
                        pingMin: realPing,
                        pingMax: realPing,
                    }));
                })
                .catch(() => {});

            // Enhanced IP Detection
            fetch('https://ipapi.co/json/')
                .then(r => r.json())
                .then(d => {
                    setGeoInfo({
                        ip: d.ip,
                        city: d.city,
                        isp: d.org,
                        country: d.country_name,
                        asn: d.asn,
                        ipv: d.ip?.includes(':') ? 'IPv6' : 'IPv4',
                        lat: d.latitude,
                        lon: d.longitude,
                    });
                })
                .catch(e => console.error('IP Detect Failed', e));
        }
        return () => {
            stopRef.current = true;
            probeController.current?.abort();
            // A cancelled run returns early without touching the UI, so a panel that was
            // closed mid-run would otherwise reopen still showing STOP and a live progress
            setStatus('idle');
            setProgress(0);
        };
    }, [isOpen]);

    if (isOpen !== historyOpen) {
        setHistoryOpen(isOpen);
        setHistoryExpanded(false);
        setSaveFailed(false);
        if (isOpen) setHistory(getHistory());
    }

    const generateConnectionAnalysis = (data, runId) => {
        setIsGeneratingAI(true);
        // Classify the measured values using local thresholds.
        setTimeout(() => {
            if (runRef.current !== runId || stopRef.current) return;
            const down = data.down;
            const ping = data.ping;
            const jitter = data.jitter;

            let insight = '';
            let recommendation = '';
            let rating = '';

            if (down > 150 && ping < 20) {
                insight = 'This test measured high download throughput and low latency.';
                recommendation =
                    'Ideal for competitive gaming, 4K multi-stream hosting, and large-scale cloud operations.';
                rating = 'Tier 1 - Ultra Performance';
            } else if (down > 50 && ping < 40) {
                insight =
                    'Solid high-speed performance detected with healthy overhead for modern digital tasks.';
                recommendation =
                    'Perfectly handles simultaneous 4K streams and lag-free standard gaming.';
                rating = 'Tier 2 - High Performance';
            } else if (down > 20) {
                insight =
                    'Your connection is stable and sufficient for standard professional use cases.';
                recommendation =
                    'Great for remote work, HD video calls, and typical streaming services.';
                rating = 'Tier 3 - Standard Reliability';
            } else {
                insight =
                    'Network bandwidth is currently restricted, which may impact high-data activities.';
                recommendation =
                    'Consider checking for background updates or contacting your ISP for a line test.';
                rating = 'Tier 4 - Basic Connectivity';
            }

            if (ping > 60 || jitter > 15) {
                insight +=
                    ' However, detectable latency variance could affect real-time interaction quality.';
            }

            setAiAnalysis({
                summary: insight,
                useCase: recommendation,
                tier: rating,
                timestamp: new Date().toLocaleTimeString(),
                ref: createAnalysisRef(),
            });
            setIsGeneratingAI(false);
        }, 800);
    };

    // --- Test Engine ---
    const runTest = async () => {
        if (status !== 'idle' && status !== 'complete') return;

        // Reset State
        setSaveFailed(false);
        setTestError('');
        setAiAnalysis(null);
        setIsGeneratingAI(false);
        setStatus('pinging');
        setProgress(0);
        stopRef.current = false;
        // A Stop followed by a new Start must not let the old run resume
        const runId = ++runRef.current;
        const cancelled = () => stopRef.current || runId !== runRef.current;
        setDownloadChart(new Array(40).fill({ val: 0 }));
        setUploadChart(new Array(40).fill({ val: 0 }));
        setLatencyData({ unloaded: [], download: [], upload: [] });

        setMetrics({
            down: 0,
            downPeak: 0,
            up: 0,
            upPeak: 0,
            ping: 0,
            pingMin: 999,
            pingMax: 0,
            jitter: 0,
            loss: 0,
        });

        const baseUrl = backendUrl || '';

        // 1. Real Latency Test (RTT to Backend)
        const pings = [];
        let jitterVal = 0;
        let pingAttempts = 0;
        let pingFailures = 0;
        for (let i = 0; i < 20; i++) {
            if (cancelled()) break;
            const start = performance.now();
            try {
                pingAttempts += 1;
                const ping = await fetch(`${baseUrl}/api/speedtest/ping`, { cache: 'no-store' });
                if (cancelled()) return;
                if (!ping.ok) throw new Error(`Ping failed (${ping.status})`);
                const end = performance.now();
                const rtt = end - start;
                pings.push(rtt);

                jitterVal =
                    pings.length > 1
                        ? Math.round(
                              pings.reduce(
                                  (sum, val, idx, arr) =>
                                      idx === 0 ? 0 : sum + Math.abs(val - arr[idx - 1]),
                                  0
                              ) /
                                  (pings.length - 1)
                          )
                        : 0;

                setMetrics(m => ({
                    ...m,
                    ping: Math.round(pings.reduce((a, b) => a + b, 0) / pings.length),
                    pingMin: Math.min(...pings),
                    pingMax: Math.max(...pings),
                    jitter: jitterVal,
                    loss: Math.round((pingFailures / pingAttempts) * 100),
                }));
            } catch (e) {
                if (cancelled()) return;
                pingFailures += 1;
                setMetrics(m => ({ ...m, loss: Math.round((pingFailures / pingAttempts) * 100) }));
                console.error('Latency check failed', e);
            }
            setProgress(Math.round((i / 20) * 15));
            await new Promise(r => setTimeout(r, 60));
        }
        if (cancelled()) return;
        setLatencyData(prev => ({ ...prev, unloaded: pings }));

        // 2. Real Download Test (Streaming 25MB)
        setStatus('download');
        const dlPings = [];
        const ulPings = [];
        const probes = [];
        const controller = new AbortController();
        probeController.current = controller;
        const sampleLatency = samples => {
            const started = performance.now();
            probes.push(
                fetch(`${baseUrl}/api/speedtest/ping`, {
                    method: 'HEAD',
                    cache: 'no-store',
                    signal: controller.signal,
                })
                    .then(response => {
                        if (response.ok && !controller.signal.aborted && !cancelled()) {
                            samples.push(performance.now() - started);
                        }
                    })
                    .catch(() => {})
            );
        };
        let downloadedBytes = 0;
        const dlStartTime = performance.now();
        let lastReportTime = dlStartTime;

        try {
            const response = await fetch(`${baseUrl}/api/speedtest/download?size=26214400`, {
                cache: 'no-store',
            });
            if (!response.ok || !response.body)
                {throw new Error(`Download failed (${response.status})`);}

            const reader = response.body.getReader();

            while (true) {
                const { done, value } = await reader.read();
                if (done || cancelled()) break;

                downloadedBytes += value.length;
                const now = performance.now();
                const totalElapsed = (now - dlStartTime) / 1000;

                if (now - lastReportTime > 150) {
                    // Update UI every 150ms
                    const avgMbps = (downloadedBytes * 8) / (totalElapsed * 1000000);

                    setMetrics(m => ({
                        ...m,
                        down: Math.round(avgMbps * 10) / 10,
                        downPeak: Math.max(m.downPeak, Math.round(avgMbps * 10) / 10),
                    }));
                    setDownloadChart(prev => [...prev.slice(1), { val: avgMbps }]);
                    setProgress(15 + Math.min(40, (downloadedBytes / 26214400) * 40));
                    lastReportTime = now;

                    // Sample latency under load
                    sampleLatency(dlPings);
                }
            }
        } catch (e) {
            downloadedBytes = 0;
            console.error('Download test failed', e);
        }
        const dlEndTime = performance.now();
        if (cancelled()) return;
        setLatencyData(prev => ({ ...prev, download: [...dlPings] }));

        // 3. Real Upload Test (10MB Payload)
        setStatus('upload');
        const uploadSize = 10485760; // 10MB
        const randomData = new Uint8Array(uploadSize);
        // getRandomValues() rejects views over 65536 bytes, so fill the payload in chunks
        for (let offset = 0; offset < uploadSize; offset += 65536) {
            window.crypto.getRandomValues(randomData.subarray(offset, offset + 65536));
        }
        const uploadBlob = new Blob([randomData], { type: 'application/octet-stream' });

        let uploadMbps = 0;
        const ulStartTime = performance.now();
        let checkStop;
        try {
            await new Promise((resolve, reject) => {
                const xhr = new XMLHttpRequest();
                xhr.open('POST', `${baseUrl}/api/speedtest/upload`);

                xhr.upload.onprogress = e => {
                    if (e.lengthComputable && !cancelled()) {
                        const now = performance.now();
                        const elapsed = (now - ulStartTime) / 1000;
                        const avgMbps = (e.loaded * 8) / (elapsed * 1000000);
                        uploadMbps = avgMbps;

                        setMetrics(m => ({
                            ...m,
                            up: Math.round(avgMbps * 10) / 10,
                            upPeak: Math.max(m.upPeak, Math.round(avgMbps * 10) / 10),
                        }));
                        setUploadChart(prev => [...prev.slice(1), { val: avgMbps }]);
                        setProgress(55 + Math.round((e.loaded / e.total) * 45));

                        if (now - lastReportTime > 200) {
                            sampleLatency(ulPings);
                            lastReportTime = now;
                        }
                    }
                };

                xhr.onload = () => {
                    if (xhr.status < 200 || xhr.status >= 300) {
                        reject(new Error(`Upload failed (${xhr.status})`));
                        return;
                    }
                    const elapsed = (performance.now() - ulStartTime) / 1000;
                    if (elapsed > 0) uploadMbps = (uploadSize * 8) / (elapsed * 1000000);
                    resolve(xhr.response);
                };
                xhr.onerror = () => reject(new Error('Upload failed'));
                xhr.onabort = () => resolve();

                checkStop = setInterval(() => {
                    if (cancelled()) xhr.abort();
                }, 100);

                xhr.send(uploadBlob);
            });
        } catch (e) {
            uploadMbps = 0;
            console.error('Upload test failed', e);
        } finally {
            clearInterval(checkStop);
        }
        if (cancelled()) return;
        // Let the last in-flight samples settle without extending the throughput timing.
        let deadline;
        try {
            await Promise.race([
                Promise.all(probes),
                new Promise(resolve => {
                    controller.signal.addEventListener('abort', resolve, { once: true });
                    deadline = setTimeout(resolve, 1500);
                }),
            ]);
        } finally {
            clearTimeout(deadline);
            controller.abort();
            if (probeController.current === controller) probeController.current = null;
        }
        if (cancelled()) return;
        setLatencyData({ unloaded: pings, download: dlPings, upload: ulPings });

        if (!pings.length && !downloadedBytes && !uploadMbps) {
            setStatus('idle');
            setProgress(0);
            setTestError('No measurements received. Check your backend URL and try again.');
            return;
        }
        if (!pings.length || !downloadedBytes || !uploadMbps) {
            setTestError('Partial test. One or more measurements could not be completed.');
        }
        // 4. Finalize
        setStatus('complete');
        setProgress(100);

        // Final Calculations
        const finalDown =
            downloadedBytes > 0
                ? (downloadedBytes * 8) / (((dlEndTime - dlStartTime) / 1000) * 1000000)
                : 0;
        // Measured values come from this run, not from the render that started it
        const finalUp = uploadMbps;
        const finalPing = pings.length > 0 ? pings.reduce((a, b) => a + b, 0) / pings.length : 0;

        // A missing phase is not a measurement of zero extra latency.
        let grade = '-';
        if (pings.length && dlPings.length && ulPings.length) {
            const mean = samples => samples.reduce((a, b) => a + b, 0) / samples.length;
            const bufferbloatScore = (mean(dlPings) + mean(ulPings)) / 2 - finalPing;
            grade = 'A+';
            if (bufferbloatScore > 5) grade = 'A';
            if (bufferbloatScore > 15) grade = 'B';
            if (bufferbloatScore > 35) grade = 'C';
            if (bufferbloatScore > 70) grade = 'D';
        }
        setBufferbloat({ grade });

        const finalResults = {
            id: Date.now(),
            date: new Date().toISOString(),
            down: Math.round(finalDown * 10) / 10,
            up: Math.round(finalUp * 10) / 10,
            ping: Math.round(finalPing),
            jitter: jitterVal,
            loss: Math.round((pingFailures / pingAttempts) * 100),
            grade,
        };

        setMetrics(m => ({
            ...m,
            down: finalResults.down,
            up: finalResults.up,
            ping: finalResults.ping,
            jitter: finalResults.jitter,
            loss: finalResults.loss,
        }));
        const saved = saveTest(finalResults);
        setSaveFailed(!saved);
        if (saved) setHistory(saved);
        if (pings.length && downloadedBytes && uploadMbps)
            {generateConnectionAnalysis(finalResults, runId);}
    };

    const reset = () => {
        stopRef.current = true;
        probeController.current?.abort();
        setStatus('idle');
        setProgress(0);
    };

    const getStats = useCallback(arr => {
        if (!arr.length) return { min: 0, max: 0, median: 0, q1: 0, q3: 0 };
        const s = [...arr].sort((a, b) => a - b);
        return {
            min: s[0],
            max: s[s.length - 1],
            median: (s[Math.floor((s.length - 1) / 2)] + s[Math.floor(s.length / 2)]) / 2,
            q1: s[Math.floor(s.length * 0.25)],
            q3: s[Math.floor(s.length * 0.75)],
        };
    }, []);

    // --- Render ---

    // Quality Scores
    const getQualityScores = () => ({
        gaming: metrics.ping < 20 && metrics.jitter < 5 ? 100 : metrics.ping < 40 ? 85 : 60,
        streaming: metrics.down > 50 ? 100 : metrics.down > 25 ? 90 : 70,
        video: metrics.up > 10 && metrics.ping < 50 ? 100 : 80,
        browsing: 95,
        cloud: metrics.down > 100 && metrics.up > 20 ? 100 : 80,
    });

    const qs = getQualityScores();
    const missingLatency = status === 'complete' && latencyData.unloaded.length === 0;

    if (!isOpen) return null;

    return (
        <AnimatePresence>
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-100 bg-[#f8f9fa] dark:bg-[#0a0a0a] overflow-y-auto font-sans"
            >
                {/* Navbar */}
                <header className="sticky top-0 z-50 bg-white/80 dark:bg-neutral-900/80 backdrop-blur-xl border-b border-neutral-200/50 dark:border-neutral-800/50">
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="bg-linear-to-tr from-indigo-500 to-purple-600 p-2 rounded-xl text-white shadow-lg shadow-indigo-500/30">
                                <ZapIcon className="h-5 w-5" />
                            </div>
                            <div>
                                <h1 className="text-base sm:text-lg font-bold tracking-tight text-neutral-900 dark:text-white">
                                    Speedtest Ultra
                                </h1>
                                <p className="hidden sm:block text-[10px] uppercase font-bold text-neutral-400 tracking-wider">
                                    Pro Diagnostics
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-3 sm:gap-4">
                            {/* Status Message */}
                            {status !== 'idle' && (
                                <motion.div
                                    initial={{ opacity: 0, x: -10 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-full text-xs font-medium text-neutral-600 dark:text-neutral-400"
                                >
                                    <span>{getStatusMessage(status)}</span>
                                </motion.div>
                            )}
                            {status !== 'idle' && (
                                <div className="hidden md:flex items-center gap-3 px-4 py-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-full text-xs font-mono">
                                    <span
                                        className={cn(
                                            status === 'pinging'
                                                ? 'text-blue-500 font-bold'
                                                : 'text-neutral-400'
                                        )}
                                    >
                                        PING
                                    </span>
                                    <span className="text-neutral-300">/</span>
                                    <span
                                        className={cn(
                                            status === 'download'
                                                ? 'text-orange-500 font-bold'
                                                : 'text-neutral-400'
                                        )}
                                    >
                                        DOWN
                                    </span>
                                    <span className="text-neutral-300">/</span>
                                    <span
                                        className={cn(
                                            status === 'upload'
                                                ? 'text-purple-500 font-bold'
                                                : 'text-neutral-400'
                                        )}
                                    >
                                        UP
                                    </span>
                                </div>
                            )}
                            <button
                                type="button"
                                onClick={onClose}
                                aria-label="Close speed test"
                                className="p-2.5 sm:p-2 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-full transition-colors min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center"
                            >
                                <X className="h-5 w-5 text-neutral-500" aria-hidden="true" />
                            </button>
                        </div>
                    </div>
                    {status !== 'idle' && status !== 'complete' && (
                        <motion.div
                            className="h-1 bg-linear-to-r from-indigo-500 via-purple-500 to-pink-500"
                            initial={{ width: 0 }}
                            animate={{ width: `${progress}%` }}
                            transition={{ ease: 'linear' }}
                        />
                    )}
                </header>

                <main className="max-w-7xl mx-auto px-3 sm:px-4 md:px-6 py-3 sm:py-4 md:py-6 space-y-3 sm:space-y-4 md:space-y-6">
                    {testError && (
                        <p role="alert" className="text-sm text-amber-700 dark:text-amber-300">
                            {testError}
                        </p>
                    )}
                    {/* Hero Section - Central Gauge */}
                    <GlassCard className="p-6 md:p-8 flex flex-col items-center justify-center relative overflow-hidden min-h-[400px]">
                        <div className="absolute top-0 left-0 w-full h-full opacity-10 pointer-events-none">
                            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-linear-to-r from-indigo-500/20 via-purple-500/20 to-pink-500/20 blur-[120px] rounded-full animate-pulse" />
                        </div>

                        <div className="relative z-10 w-full flex flex-col items-center">
                            {/* Selected Mode Indicator */}
                            <div className="flex gap-4 mb-8">
                                <div
                                    className={cn(
                                        'px-4 py-2 rounded-xl transition-all duration-500 flex items-center gap-2',
                                        status === 'download'
                                            ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/30 scale-105'
                                            : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-400 opacity-50'
                                    )}
                                >
                                    <DownloadIcon className="h-4 w-4" />
                                    <span className="text-xs font-bold uppercase tracking-widest">
                                        Download
                                    </span>
                                </div>
                                <div
                                    className={cn(
                                        'px-4 py-2 rounded-xl transition-all duration-500 flex items-center gap-2',
                                        status === 'upload'
                                            ? 'bg-purple-500 text-white shadow-lg shadow-purple-500/30 scale-105'
                                            : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-400 opacity-50'
                                    )}
                                >
                                    <UploadIcon className="h-4 w-4" />
                                    <span className="text-xs font-bold uppercase tracking-widest">
                                        Upload
                                    </span>
                                </div>
                            </div>

                            <SpeedGauge
                                value={
                                    status === 'download'
                                        ? metrics.down
                                        : status === 'upload'
                                          ? metrics.up
                                          : status === 'complete'
                                            ? metrics.down
                                            : 0
                                }
                                maxValue={300}
                                color={
                                    status === 'download'
                                        ? '#f97316'
                                        : status === 'upload'
                                          ? '#a855f7'
                                          : '#6366f1'
                                }
                                label="Mbps"
                                status={status}
                            />

                            <div className="mt-8 flex gap-8">
                                <div className="text-center">
                                    <div className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-1">
                                        Ping
                                    </div>
                                    <div className="text-xl font-bold text-neutral-900 dark:text-white tabular-nums">
                                        {missingLatency ? '—' : metrics.ping}
                                        <span className="text-xs ml-0.5 opacity-50">ms</span>
                                    </div>
                                </div>
                                <div className="text-center">
                                    <div className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-1">
                                        Jitter
                                    </div>
                                    <div className="text-xl font-bold text-neutral-900 dark:text-white tabular-nums">
                                        {missingLatency ? '—' : metrics.jitter}
                                        <span className="text-xs ml-0.5 opacity-50">ms</span>
                                    </div>
                                </div>
                                <div className="text-center">
                                    <div className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-1">
                                        Loss
                                    </div>
                                    <div className="text-xl font-bold text-neutral-900 dark:text-white tabular-nums">
                                        {metrics.loss}
                                        <span className="text-xs ml-0.5 opacity-50">/</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Bottom Charts Overlay */}
                        <div className="absolute inset-x-0 bottom-0 grid grid-cols-2 gap-0 h-24 opacity-20 pointer-events-none">
                            <SpeedChart
                                data={downloadChart}
                                color="#f97316"
                                isActive={status === 'download'}
                            />
                            <SpeedChart
                                data={uploadChart}
                                color="#a855f7"
                                isActive={status === 'upload'}
                            />
                        </div>
                    </GlassCard>

                    {/* Connection Quality Indicator */}
                    {status === 'complete' && !missingLatency && metrics.down > 0 && (
                        <motion.div
                            initial={{ opacity: 0, y: 20, scale: 0.95 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{ delay: 0.3 }}
                        >
                            <GlassCard className="p-4 sm:p-5 md:p-6">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="text-3xl sm:text-4xl">
                                            {
                                                getConnectionQuality(
                                                    metrics.down,
                                                    metrics.up,
                                                    metrics.ping
                                                ).icon
                                            }
                                        </div>
                                        <div>
                                            <div className="text-xs sm:text-sm font-semibold text-neutral-500 uppercase tracking-wider">
                                                Connection Quality
                                            </div>
                                            <div
                                                className={cn(
                                                    'text-2xl sm:text-3xl font-bold',
                                                    getConnectionQuality(
                                                        metrics.down,
                                                        metrics.up,
                                                        metrics.ping
                                                    ).color
                                                )}
                                            >
                                                {
                                                    getConnectionQuality(
                                                        metrics.down,
                                                        metrics.up,
                                                        metrics.ping
                                                    ).quality
                                                }
                                            </div>
                                        </div>
                                    </div>
                                    <div className="hidden sm:flex flex-col items-end gap-1">
                                        <div className="flex items-center gap-4">
                                            <div className="text-xs text-neutral-500">Download</div>
                                            <div className="font-mono font-bold text-sm">
                                                {metrics.down.toFixed(1)} Mbps
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-4">
                                            <div className="text-xs text-neutral-500">Upload</div>
                                            <div className="font-mono font-bold text-sm">
                                                {metrics.up.toFixed(1)} Mbps
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-4">
                                            <div className="text-xs text-neutral-500">Latency</div>
                                            <div className="font-mono font-bold text-sm">
                                                {metrics.ping} ms
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </GlassCard>
                        </motion.div>
                    )}

                    {/* Secondary Metrics */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 sm:gap-3 md:gap-4">
                        <MetricCard
                            icon={Activity}
                            label="Ping"
                            value={missingLatency ? '—' : metrics.ping}
                            unit="ms"
                            color="text-emerald-500"
                            subtext={missingLatency ? 'No samples' : `${metrics.pingMin} - ${metrics.pingMax} ms`}
                        />
                        <MetricCard
                            icon={Waves}
                            label="Jitter"
                            value={missingLatency ? '—' : metrics.jitter}
                            unit="ms"
                            color="text-amber-500"
                            subtext="Variance"
                        />
                        <MetricCard
                            icon={AlertTriangle}
                            label="Loss"
                            value={metrics.loss}
                            unit="%"
                            color="text-rose-500"
                            subtext="Packet Loss"
                        />
                        <MetricCard
                            icon={Globe}
                            label="Server"
                            value={serverInfo.city}
                            unit=""
                            color="text-blue-500"
                            subtext={serverInfo.country}
                        />
                        <div className="col-span-2 sm:col-span-3 md:col-span-4 lg:col-span-1">
                            <button
                                onClick={
                                    status === 'idle' || status === 'complete' ? runTest : reset
                                }
                                className="w-full h-20 sm:h-22 md:h-24 flex items-center justify-center gap-2.5 font-bold text-base sm:text-lg px-6 py-4 rounded-2xl bg-linear-to-br from-indigo-500 to-purple-600 text-white hover:from-indigo-600 hover:to-purple-700 transition-all shadow-lg hover:shadow-xl active:scale-95"
                            >
                                {status === 'idle' || status === 'complete' ? (
                                    <>
                                        <Play className="h-6 w-6 fill-current" />
                                        <span className="font-bold uppercase tracking-wide">
                                            {status === 'complete' ? 'RETEST' : 'START'}
                                        </span>
                                    </>
                                ) : (
                                    <>
                                        <X className="h-6 w-6" />
                                        <span className="font-bold uppercase tracking-wide">
                                            STOP
                                        </span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>

                    {/* Advanced Analysis Grid */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-4 md:gap-6">
                        {/* 1. Network Health Radar */}
                        <GlassCard className="p-3 sm:p-4 md:p-5 lg:p-6">
                            <div className="flex items-center gap-2 mb-3 sm:mb-4 md:mb-6">
                                <Target className="h-5 w-5 text-neutral-500" />
                                <h3 className="font-bold text-neutral-900 dark:text-white">
                                    Use Case Performance
                                </h3>
                            </div>
                            <div className="h-[180px] sm:h-[220px] md:h-[250px] w-full">
                                {missingLatency ? (
                                    <span>Latency unavailable</span>
                                ) : status === 'complete' ? (
                                    <ResponsiveContainer width="100%" height="100%">
                                        <RadarChart
                                            cx="50%"
                                            cy="50%"
                                            outerRadius="80%"
                                            data={[
                                                { subject: 'Gaming', A: qs.gaming, fullMark: 100 },
                                                {
                                                    subject: 'Stream',
                                                    A: qs.streaming,
                                                    fullMark: 100,
                                                },
                                                {
                                                    subject: 'Video Calls',
                                                    A: qs.video,
                                                    fullMark: 100,
                                                },
                                                {
                                                    subject: 'Browsing',
                                                    A: qs.browsing,
                                                    fullMark: 100,
                                                },
                                                { subject: 'Cloud', A: qs.cloud, fullMark: 100 },
                                            ]}
                                        >
                                            <PolarGrid stroke="#e5e7eb" />
                                            <PolarAngleAxis
                                                dataKey="subject"
                                                tick={{ fill: '#9ca3af', fontSize: 11 }}
                                            />
                                            <PolarRadiusAxis
                                                angle={30}
                                                domain={[0, 100]}
                                                tick={false}
                                            />
                                            <Radar
                                                name="Score"
                                                dataKey="A"
                                                stroke="#6366f1"
                                                strokeWidth={2}
                                                fill="#6366f1"
                                                fillOpacity={0.3}
                                            />
                                        </RadarChart>
                                    </ResponsiveContainer>
                                ) : (
                                    <div className="h-full flex flex-col items-center justify-center text-neutral-400">
                                        <Target className="h-12 w-12 mb-2 opacity-20" />
                                        <span className="text-xs">Run test to analyze</span>
                                    </div>
                                )}
                            </div>
                        </GlassCard>

                        {/* 2. Latency Heatmap/Boxplots */}
                        <GlassCard className="p-3 sm:p-4 md:p-5 lg:col-span-2">
                            <div className="flex items-center justify-between mb-6">
                                <div className="flex items-center gap-2">
                                    <Layers className="h-5 w-5 text-neutral-500" />
                                    <h3 className="font-bold text-neutral-900 dark:text-white">
                                        Latency Distribution
                                    </h3>
                                </div>
                                {status === 'complete' && (
                                    <GradeBadge grade={bufferbloat.grade} size="sm" />
                                )}
                            </div>

                            <div className="space-y-6">
                                <BoxPlot
                                    label="Idle Latency"
                                    count={latencyData.unloaded.length}
                                    {...getStats(latencyData.unloaded)}
                                    color="#10b981"
                                />
                                <BoxPlot
                                    label="Download Latency (Loaded)"
                                    count={latencyData.download.length}
                                    {...getStats(latencyData.download)}
                                    color="#f97316"
                                />
                                <BoxPlot
                                    label="Upload Latency (Loaded)"
                                    count={latencyData.upload.length}
                                    {...getStats(latencyData.upload)}
                                    color="#a855f7"
                                />
                            </div>
                        </GlassCard>

                        {/* 3. Connection report */}
                        <AnimatePresence>
                            {(aiAnalysis || isGeneratingAI) && (
                                <motion.div
                                    initial={{ opacity: 0, scale: 0.95 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    className="lg:col-span-3"
                                >
                                    <GlassCard className="p-6 relative overflow-hidden border-indigo-500/20 shadow-indigo-500/5 min-h-[180px]">
                                        <div className="absolute top-0 right-0 p-12 bg-indigo-500/5 blur-[100px] rounded-full" />

                                        <div className="flex items-center justify-between mb-6">
                                            <div className="flex items-center gap-3">
                                                <div className="p-2.5 rounded-xl bg-linear-to-tr from-indigo-500 to-purple-600 text-white shadow-lg">
                                                    <Sparkles className="h-5 w-5" />
                                                </div>
                                                <div>
                                                    <h3 className="font-bold text-neutral-900 dark:text-white">
                                                        Connection Insights
                                                    </h3>
                                                    <p className="text-[10px] text-neutral-400 font-bold uppercase tracking-widest">
                                                        Rule-based analysis
                                                    </p>
                                                </div>
                                            </div>
                                            {aiAnalysis && (
                                                <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-800 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 uppercase">
                                                    {aiAnalysis.tier}
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex gap-4 sm:gap-6">
                                            <div className="hidden sm:flex shrink-0 w-12 h-12 rounded-2xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 items-center justify-center text-indigo-500">
                                                <Bot className="h-6 w-6" />
                                            </div>
                                            <div className="flex-1">
                                                {isGeneratingAI ? (
                                                    <div className="space-y-3 py-2">
                                                        <div className="h-4 bg-neutral-100 dark:bg-neutral-800 rounded-full w-3/4 animate-pulse" />
                                                        <div className="h-4 bg-neutral-100 dark:bg-neutral-800 rounded-full w-1/2 animate-pulse" />
                                                    </div>
                                                ) : (
                                                    <div className="space-y-4">
                                                        <p className="text-sm sm:text-base leading-relaxed text-neutral-700 dark:text-neutral-300 font-medium">
                                                            {aiAnalysis?.summary}
                                                        </p>
                                                        <div className="flex items-start gap-2 p-3 bg-indigo-50/50 dark:bg-indigo-950/20 rounded-xl border border-indigo-100/50 dark:border-indigo-500/10">
                                                            <Target className="h-4 w-4 text-indigo-500 mt-0.5 shrink-0" />
                                                            <p className="text-xs text-indigo-700 dark:text-indigo-300 leading-normal font-semibold italic">
                                                                {aiAnalysis?.useCase}
                                                            </p>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {aiAnalysis && (
                                            <div className="mt-6 pt-4 border-t border-neutral-100 dark:border-neutral-800 flex justify-between items-center text-[10px] font-mono text-neutral-400">
                                                <div className="flex items-center gap-2">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                                                    Evaluation Complete
                                                </div>
                                                <span className="uppercase">
                                                    REF: {aiAnalysis.ref} • {aiAnalysis.timestamp}
                                                </span>
                                            </div>
                                        )}
                                    </GlassCard>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>

                    {/* Technical Reports */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 md:gap-6">
                        {/* Map */}
                        <GlassCard className="overflow-hidden h-48 sm:h-56 md:h-64 relative group">
                            <div className="absolute inset-0 z-0">
                                {Number.isFinite(geoInfo.lat) && Number.isFinite(geoInfo.lon) ? (
                                    <iframe
                                        title="Connection location map"
                                        width="100%"
                                        height="100%"
                                        frameBorder="0"
                                        scrolling="no"
                                        marginHeight="0"
                                        marginWidth="0"
                                        src={`https://www.openstreetmap.org/export/embed.html?bbox=${geoInfo.lon - 10},${geoInfo.lat - 10},${geoInfo.lon + 10},${geoInfo.lat + 10}&layer=mapnik&marker=${geoInfo.lat},${geoInfo.lon}`}
                                        className="grayscale opacity-60 group-hover:grayscale-0 group-hover:opacity-100 transition-all duration-700"
                                    />
                                ) : (
                                    <p className="p-4 text-sm text-muted-foreground">
                                        Location unavailable
                                    </p>
                                )}
                            </div>
                            <div className="absolute inset-0 bg-linear-to-t from-white/90 via-transparent to-transparent dark:from-black/80 pointer-events-none" />
                            <div className="absolute bottom-6 left-6 right-6 z-10 flex justify-between items-end">
                                <div>
                                    <div className="flex items-center gap-2 mb-1">
                                        <MapPin className="h-4 w-4 text-red-500" />
                                        <span className="font-bold text-neutral-900 dark:text-white">
                                            {geoInfo.city}, {geoInfo.country}
                                        </span>
                                    </div>
                                    <div className="text-xs text-neutral-500">
                                        {geoInfo.isp} • {geoInfo.ipv}
                                    </div>
                                </div>
                                <div className="text-right hidden sm:block">
                                    <div className="text-xs uppercase font-bold text-neutral-400">
                                        Server
                                    </div>
                                    <div className="font-bold">{serverInfo.city}</div>
                                </div>
                            </div>
                        </GlassCard>

                        {/* Insights & Diagnostics */}
                        <GlassCard className="p-6 md:col-span-1 lg:col-span-1 border-indigo-500/20 shadow-indigo-500/5">
                            <div className="flex items-center justify-between mb-6">
                                <div className="flex items-center gap-2">
                                    <Brain className="h-5 w-5 text-indigo-500" />
                                    <h3 className="font-bold text-neutral-900 dark:text-white">
                                        Neural Diagnostics
                                    </h3>
                                </div>
                                {status === 'complete' && !missingLatency && (
                                    <div className="flex items-center gap-1 px-2 py-1 rounded-md bg-green-100 dark:bg-green-500/20 text-green-600 text-[10px] font-bold">
                                        <Activity className="h-3 w-3" />
                                        STABLE
                                    </div>
                                )}
                            </div>

                            <div className="space-y-4">
                                {[
                                    {
                                        k: 'Video Streaming',
                                        v:
                                            metrics.down > 25
                                                ? '4K Ultra HD'
                                                : metrics.down > 15
                                                  ? '1080p HD'
                                                  : '720p',
                                        i: Monitor,
                                        c:
                                            metrics.down > 25
                                                ? 'text-emerald-500'
                                                : 'text-amber-500',
                                    },
                                    {
                                        k: 'Gaming Performance',
                                        v:
                                            missingLatency ? 'Unavailable' : metrics.ping < 30
                                                ? 'E-Sports Ready'
                                                : metrics.ping < 60
                                                  ? 'Good'
                                                  : 'Lags Likely',
                                        i: Gamepad2,
                                        c: missingLatency ? 'text-neutral-400' : metrics.ping < 30 ? 'text-emerald-500' : 'text-rose-500',
                                    },
                                    {
                                        k: 'Cloud Workloads',
                                        v: metrics.up > 20 ? 'Optimal' : 'Slight Latency',
                                        i: UploadIcon,
                                        c: metrics.up > 20 ? 'text-blue-500' : 'text-neutral-400',
                                    },
                                    {
                                        k: 'Download Time (5GB)',
                                        v: `${Math.round(40000 / (metrics.down || 1))}s`,
                                        i: FileDown,
                                        c: 'text-indigo-500',
                                    },
                                    {
                                        k: 'Video Calls',
                                        v:
                                            missingLatency ? 'Unavailable' : metrics.jitter < 10
                                                ? 'Crystal Clear'
                                                : 'Potential Choppiness',
                                        i: Video,
                                        c:
                                            missingLatency ? 'text-neutral-400' : metrics.jitter < 10
                                                ? 'text-emerald-500'
                                                : 'text-amber-500',
                                    },
                                ].map((item, idx) => (
                                    <motion.div
                                        key={idx}
                                        initial={false}
                                        animate={{ opacity: 1, x: 0 }}
                                        transition={{ delay: idx * 0.1 }}
                                        className="flex items-center justify-between p-3 bg-neutral-50 dark:bg-neutral-800/30 rounded-xl border border-neutral-200/50 dark:border-neutral-700/30 group hover:border-indigo-500/30 transition-colors"
                                    >
                                        <div className="flex items-center gap-3">
                                            <div
                                                className={cn(
                                                    'p-1.5 rounded-lg bg-white dark:bg-neutral-800 shadow-xs',
                                                    item.c
                                                )}
                                            >
                                                <item.i className="h-4 w-4" />
                                            </div>
                                            <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                                                {item.k}
                                            </span>
                                        </div>
                                        <span className="text-xs font-bold text-neutral-900 dark:text-white">
                                            {item.v}
                                        </span>
                                    </motion.div>
                                ))}
                            </div>
                        </GlassCard>
                    </div>

                    {saveFailed && (
                        <p role="status">This result could not be saved to browser history.</p>
                    )}
                    {/* History Table */}
                    {history.length > 0 && (
                        <GlassCard className="p-6">
                            <div className="flex items-center justify-between mb-6">
                                <h3 className="font-bold">Recent Tests</h3>
                                {history.length > RECENT_TEST_LIMIT && (
                                    <button
                                        type="button"
                                        aria-expanded={historyExpanded}
                                        onClick={() => setHistoryExpanded(open => !open)}
                                        className="text-xs font-bold text-indigo-500 hover:text-indigo-600 flex items-center gap-1"
                                    >
                                        {historyExpanded ? 'SHOW LESS' : 'VIEW ALL'}
                                        <ArrowDown
                                            aria-hidden="true"
                                            className={`h-3 w-3 ${historyExpanded ? 'rotate-180' : ''}`}
                                        />
                                    </button>
                                )}
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="text-neutral-400 text-xs uppercase border-b border-neutral-200 dark:border-neutral-800">
                                        <tr>
                                            <th className="pb-3 font-medium">Date</th>
                                            <th className="pb-3 font-medium">Download</th>
                                            <th className="pb-3 font-medium">Upload</th>
                                            <th className="pb-3 font-medium">Ping</th>
                                            <th className="pb-3 font-medium">Grade</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                                        {(historyExpanded ? history : history.slice(0, RECENT_TEST_LIMIT)).map(h => (
                                            <tr key={h.id} className="group">
                                                <td className="py-3 text-neutral-500">
                                                    {new Date(h.date).toLocaleDateString()}
                                                </td>
                                                <td className="py-3 font-bold">
                                                    {h.down}{' '}
                                                    <span className="text-[10px] text-neutral-400 font-normal">
                                                        Mbps
                                                    </span>
                                                </td>
                                                <td className="py-3 font-bold">
                                                    {h.up}{' '}
                                                    <span className="text-[10px] text-neutral-400 font-normal">
                                                        Mbps
                                                    </span>
                                                </td>
                                                <td className="py-3">
                                                    {h.loss === 100 ? '—' : h.ping}{' '}
                                                    <span className="text-[10px] text-neutral-400">
                                                        ms
                                                    </span>
                                                </td>
                                                <td className="py-3">
                                                    <span className="text-xs font-bold px-2 py-1 bg-neutral-100 dark:bg-neutral-800 rounded">
                                                        {h.grade || '-'}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </GlassCard>
                    )}
                </main>
            </motion.div>
        </AnimatePresence>
    );
};

export default SpeedtestPanel;
