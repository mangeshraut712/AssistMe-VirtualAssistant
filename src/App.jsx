import { useState, useEffect, useRef, useCallback, Suspense, lazy } from 'react';
import { createInitialChatState, saveHistory, trimForRegenerate } from './lib/conversations';
import { createApiClient } from './lib/apiClient';
import { requestMessages } from './lib/requestMessages';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { Routes, Route, useNavigate, useLocation, matchPath } from 'react-router-dom';
import { LOCAL_MODEL, runLocalTool } from './lib/localTools';
import { sanitizeBackendUrl } from './utils/urlSafety';
import './workspace.css';

const onPages = window.location.hostname.endsWith('.github.io');

// Layout Components
import Sidebar from './components/layout/Sidebar';
import Header from './components/layout/Header';
import ChatArea from './components/layout/ChatArea';

// Feature Modals (Lazy Loaded)
const SettingsModal = lazy(() => import('./components/features/SettingsModal'));
const UnifiedToolsPanel = lazy(() => import('./components/features/UnifiedToolsPanel'));
const GrokipediaPanel = lazy(() => import('./components/features/GrokipediaPanel'));
const AdvancedVoiceMode = lazy(() => import('./components/features/AdvancedVoiceMode'));
const FileUploadPanel = lazy(() => import('./components/features/FileUploadPanel'));
const ImageGenerationPanel = lazy(() => import('./components/features/ImageGenerationPanel'));
const SpeedtestPanel = lazy(() => import('./components/features/SpeedtestPanel'));
const LocalJsonPanel = lazy(() => import('./components/features/LocalJsonPanel'));

const MODELS = [
    { id: LOCAL_MODEL, name: 'Local tools' },
    // Default / Featured
    {
        id: 'x-ai/grok-4.1-fast:free',
        name: 'xAI: Grok 4.1 Fast (Free)',
        provider: 'xAI',
        free: true,
    },

    // Voice-Optimized with Gemini Native Audio
    {
        id: 'google/gemini-2.5-flash',
        name: '🎤 Gemini 2.5 Flash (Native Audio)',
        provider: 'Google',
        free: false,
        voiceOptimized: true,
        nativeAudio: true,
    },
    {
        id: 'google/gemini-2.0-flash-001:free',
        name: '🎤 Gemini 2.0 Flash (Free)',
        provider: 'Google',
        free: true,
        voiceOptimized: true,
    },

    // Free Models (Priority 1)
    {
        id: 'meta-llama/llama-3.3-70b-instruct:free',
        name: 'Meta Llama 3.3 70B Instruct (Free)',
        provider: 'Meta',
        free: true,
    },
    {
        id: 'nvidia/nemotron-nano-9b-v2:free',
        name: 'NVIDIA: Nemotron Nano 9B V2 (Free)',
        provider: 'NVIDIA',
        free: true,
    },
    {
        id: 'nex-agi/deepseek-v3.1-nex-n1:free',
        name: 'Nex AGI: DeepSeek V3.1 Nex N1 (Free)',
        provider: 'Nex AGI',
        free: true,
    },
    {
        id: 'amazon/nova-2-lite-v1:free',
        name: 'Amazon: Nova 2 Lite (Free)',
        provider: 'Amazon',
        free: true,
    },
    {
        id: 'google/gemma-3-27b-it:free',
        name: 'Google: Gemma 3 27B IT (Free)',
        provider: 'Google',
        free: true,
    },
    {
        id: 'nvidia/nemotron-nano-12b-v2-vl:free',
        name: 'NVIDIA: Nemotron Nano 12B V2 VL (Free)',
        provider: 'NVIDIA',
        free: true,
    },
    {
        id: 'meituan/longcat-flash-chat:free',
        name: 'Meituan: LongCat Flash Chat (Free)',
        provider: 'Meituan',
        free: true,
    },
    {
        id: 'alibaba/tongyi-deepresearch-30b-a3b:free',
        name: 'Alibaba: Tongyi DeepResearch 30B A3B (Free)',
        provider: 'Alibaba',
        free: true,
    },

    // Premium Models (Priority 2)
    {
        id: 'google/gemini-2.5-pro',
        name: 'Google: Gemini 2.5 Pro',
        provider: 'Google',
        free: false,
    },
    { id: 'x-ai/grok-code-fast-1', name: 'xAI: Grok Code Fast 1', provider: 'xAI', free: false },
    { id: 'perplexity/sonar', name: 'Perplexity: Sonar', provider: 'Perplexity', free: false },
    {
        id: 'anthropic/claude-3-haiku',
        name: 'Anthropic Claude 3 Haiku',
        provider: 'Anthropic',
        free: false,
    },
    { id: 'openai/gpt-4o-mini', name: 'OpenAI GPT-4o Mini', provider: 'OpenAI', free: false },
];

const LoadingOverlay = () => (
    <div className="fixed inset-0 bg-background/70 backdrop-blur-xs flex items-center justify-center z-50">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary border-t-transparent"></div>
    </div>
);

function App() {
    const navigate = useNavigate();
    const location = useLocation();

    // Read storage once so a corrupt value cannot crash the first render
    // and the fallback chat id stays consistent across both pieces of state.
    const [chatSeed] = useState(createInitialChatState);
    const [conversations, setConversations] = useState(chatSeed.conversations);
    const [currentChatId, setCurrentChatId] = useState(chatSeed.currentChatId);

    const lastSaved = useRef(chatSeed.savedConversations);
    const pendingRenames = useRef(new Set());
    useEffect(() => {
        try {
            const saved = saveHistory(
                localStorage,
                lastSaved.current,
                conversations,
                pendingRenames.current
            );
            pendingRenames.current.clear();
            lastSaved.current = conversations;
            if (saved.some(chat => chat.id === currentChatId)) {
                localStorage.setItem('currentChatId', currentChatId);
            }
        } catch (error) {
            console.warn('Unable to save conversations:', error);
        }
    }, [conversations, currentChatId]);

    // Keep unsent text in memory and separate from each conversation's saved history.
    const [drafts, setDrafts] = useState(() => new Map());
    const input = drafts.get(currentChatId) || '';
    const setInput = useCallback(
        value => {
            setDrafts(previous => {
                const next = new Map(previous);
                const draft =
                    typeof value === 'function' ? value(previous.get(currentChatId) || '') : value;
                if (draft) next.set(currentChatId, draft);
                else next.delete(currentChatId);
                return next;
            });
        },
        [currentChatId]
    );
    const composer = useRef(null);
    const [loadingChatId, setLoadingChatId] = useState(null);
    // Keep requests serialized, but only mark the requesting conversation as busy.
    const isLoading = loadingChatId !== null;
    const currentChatLoading = loadingChatId === currentChatId;
    const [selectedModel, setSelectedModel] = useState(
        onPages ? LOCAL_MODEL : 'x-ai/grok-4.1-fast:free'
    );
    const [showSidebar, setShowSidebar] = useState(() => {
        // Show sidebar by default on desktop (md breakpoint is 768px)
        return typeof window !== 'undefined' && window.innerWidth >= 768;
    });

    useEffect(() => {
        const desktop = window.matchMedia('(min-width: 768px)');
        const syncSidebar = () => setShowSidebar(desktop.matches);
        desktop.addEventListener('change', syncSidebar);
        return () => desktop.removeEventListener('change', syncSidebar);
    }, []);

    // Derived state for current messages
    const currentConversation = conversations.find(c => c.id === currentChatId) || conversations[0];
    const [preview, setPreview] = useState(null);
    const [failedRegeneration, setFailedRegeneration] = useState(null);
    const messages = (currentChatLoading && preview) || currentConversation?.messages || [];

    const [pendingUploads, setPendingUploads] = useState([]);
    const [settings, setSettings] = useState({
        language: 'en',
        theme: 'light',
        advanced: false,
        backendUrl: '', // Empty string for relative path (proxy)
    });

    const localMode = selectedModel === LOCAL_MODEL;
    const backendUrl = sanitizeBackendUrl(settings.backendUrl);
    const backendUnavailable = !backendUrl && (onPages || Boolean(settings.backendUrl));
    const needsBackend = !localMode && backendUnavailable;
    const [systemDark, setSystemDark] = useState(
        () => window.matchMedia('(prefers-color-scheme: dark)').matches
    );
    const dark = settings.theme === 'system' ? systemDark : settings.theme === 'dark';

    useEffect(() => {
        const media = window.matchMedia('(prefers-color-scheme: dark)');
        const changed = e => setSystemDark(e.matches);
        media.addEventListener('change', changed);
        return () => media.removeEventListener('change', changed);
    }, []);

    // Initialize marked
    useEffect(() => {
        marked.setOptions({ breaks: true, gfm: true });
    }, []);

    // Theme handler
    useEffect(() => {
        const root = window.document.documentElement;
        root.classList.remove('light', 'dark');
        root.classList.add(dark ? 'dark' : 'light');
    }, [dark]);

    // Full-screen panels can cover the sidebar or reserve their own shortcut.
    const chatSearchEnabled =
        location.pathname === '/' || Boolean(matchPath('/tools/json', location.pathname));
    useEffect(() => {
        if (!chatSearchEnabled) return;
        const search = event => {
            if (
                (event.metaKey || event.ctrlKey) &&
                event.key.toLowerCase() === 'k' &&
                !event.defaultPrevented &&
                !event.isComposing &&
                !event.altKey &&
                !event.shiftKey &&
                !event.target.closest?.('[role="dialog"], dialog')
            ) {
                event.preventDefault();
                setShowSidebar(true);
                requestAnimationFrame(() => {
                    const input = document.getElementById('chat-search');
                    input?.focus();
                    input?.select();
                });
            }
        };
        window.addEventListener('keydown', search);
        return () => window.removeEventListener('keydown', search);
    }, [chatSearchEnabled]);

    // Keep viewport height accurate on mobile Safari/Chrome
    useEffect(() => {
        if (typeof window === 'undefined') return;

        const syncAppHeight = () => {
            document.documentElement.style.setProperty('--app-height', `${window.innerHeight}px`);
        };

        syncAppHeight();
        window.addEventListener('resize', syncAppHeight);
        window.addEventListener('orientationchange', syncAppHeight);
        return () => {
            window.removeEventListener('resize', syncAppHeight);
            window.removeEventListener('orientationchange', syncAppHeight);
        };
    }, []);

    // Chat Management
    const createNewChat = () => {
        const newChat = { id: Date.now(), title: 'New Chat', messages: [] };
        setConversations(prev => [newChat, ...prev]);
        setCurrentChatId(newChat.id);
        if (window.innerWidth < 768) setShowSidebar(false);
        navigate('/');
    };

    const selectChat = chatId => {
        setCurrentChatId(chatId);
        if (window.innerWidth < 768) setShowSidebar(false);
        navigate('/');
    };

    const renameChat = (chatId, newTitle) => {
        pendingRenames.current.add(chatId);
        setConversations(prev => prev.map(c => (c.id === chatId ? { ...c, title: newTitle } : c)));
    };

    const deleteChat = chatId => {
        if (!window.confirm('Delete this chat and its messages?')) return;
        setDrafts(previous => {
            const next = new Map(previous);
            next.delete(chatId);
            return next;
        });
        const newConversations = conversations.filter(c => c.id !== chatId);
        if (newConversations.length === 0) {
            const newChat = { id: Date.now(), title: 'New Chat', messages: [] };
            setConversations([newChat]);
            setCurrentChatId(newChat.id);
        } else {
            setConversations(newConversations);
            if (currentChatId === chatId) {
                setCurrentChatId(newConversations[0].id);
            }
        }
    };

    const updateCurrentChatMessages = newMessages => {
        setConversations(prev =>
            prev.map(conv =>
                conv.id === currentChatId
                    ? {
                          ...conv,
                          messages: newMessages,
                          title:
                              newMessages.length > 0 && conv.title === 'New Chat'
                                  ? newMessages[0].content.trim().slice(0, 60) +
                                    (newMessages[0].content.trim().length > 60 ? '…' : '')
                                  : conv.title,
                      }
                    : conv
            )
        );
    };

    const featureRoutes = {
        imageGen: '/imagine',
        voiceMode: '/voice',
        grokipedia: '/grokipedia',
        aiStudio: '/ai-studio',
        speedtest: '/speedtest',
        fileUpload: '/files',
        settings: '/settings',
    };

    // Quick Action Handler
    const handleQuickAction = action => {
        if (action.key && featureRoutes[action.key]) {
            navigate(featureRoutes[action.key]);
            return;
        }
        if (action.text) {
            setInput(action.text);
            composer.current?.focus();
            requestAnimationFrame(() =>
                composer.current?.setSelectionRange(
                    action.selection ?? action.text.length,
                    action.text.length
                )
            );
        }
    };

    // Send Message (Streaming Implementation)
    const streamAssistantReply = async (history, regenerating = false) => {
        setFailedRegeneration(null);
        if (localMode) {
            updateCurrentChatMessages([
                ...history,
                {
                    role: 'assistant',
                    content: runLocalTool(history.at(-1).content),
                    metadata: { model: 'Local tools', local: true },
                },
            ]);
            return;
        }
        const assistantMsg = { role: 'assistant', content: '' };
        const messagesWithPlaceholder = [...history, assistantMsg];
        // Keep the saved conversation intact until a replacement stream succeeds.
        const display = regenerating ? setPreview : updateCurrentChatMessages;
        display(messagesWithPlaceholder);
        setLoadingChatId(currentChatId);

        const startTime = Date.now();
        let assistantContent = '';
        let firstTokenTime = null;
        let metadata = null;

        const paint = (render = display) => {
            render([
                ...history,
                {
                    ...assistantMsg,
                    content: assistantContent,
                    metadata: metadata
                        ? {
                              ...metadata,
                              latency: firstTokenTime ? firstTokenTime - startTime : 0,
                              totalTime: Date.now() - startTime,
                          }
                        : null,
                },
            ]);
        };

        try {
            const api = createApiClient({ baseUrl: backendUrl });
            await api.streamChat({
                messages: requestMessages(history),
                model: selectedModel,
                preferred_language: settings.language,
                onDelta: content => {
                    if (!firstTokenTime) firstTokenTime = Date.now();
                    assistantContent += content;
                    paint();
                },
                onMetadata: meta => {
                    metadata = meta;
                    paint();
                },
                onDone: ({ model }) => {
                    if (typeof model !== 'string' || !model.trim()) return;
                    metadata = { ...metadata, model: model.trim() };
                    paint();
                },
                onError: err => {
                    const message = typeof err === 'string' ? err : err?.message || 'Stream error';
                    throw new Error(message);
                },
            });
            if (!assistantContent.trim()) throw new Error('Empty reply');
            if (regenerating) paint(updateCurrentChatMessages);
        } catch (error) {
            console.error('Chat error:', error);
            if (regenerating) {
                setFailedRegeneration(currentChatId);
                return;
            }
            updateCurrentChatMessages([
                ...history,
                {
                    role: 'assistant',
                    content:
                        'No reply from the chat service. Check the backend URL in Settings, then use Regenerate to try again.',
                    metadata: { failed: true },
                },
            ]);
        } finally {
            setPreview(null);
            setLoadingChatId(null);
        }
    };

    const sendMessage = async (text = input) => {
        if (!text.trim() || isLoading || needsBackend) return;

        const userMsg = {
            role: 'user',
            content: text,
            ...(localMode && { metadata: { local: true } }),
        };
        const updatedMessages = [...messages, userMsg];
        updateCurrentChatMessages(updatedMessages);
        setInput('');
        await streamAssistantReply(updatedMessages);
    };

    const regenerateFrom = async index => {
        if (isLoading || needsBackend || localMode) return;
        const history = trimForRegenerate(messages, index);
        if (!history) return;
        await streamAssistantReply(history, true);
    };

    // Render Markdown Content
    const renderContent = content => {
        try {
            const html = marked.parse(String(content ?? ''));
            const safeHtml = DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
            return (
                <div
                    dangerouslySetInnerHTML={{ __html: safeHtml }}
                    className="prose dark:prose-invert max-w-none"
                />
            );
        } catch {
            return <div>{content}</div>;
        }
    };

    return (
        <div
            className="workspace flex h-screen bg-background text-foreground overflow-hidden selection:bg-primary/20"
            style={{ height: 'var(--app-height, 100vh)' }}
        >
            <Sidebar
                chatSearchEnabled={chatSearchEnabled}
                show={showSidebar}
                onClose={() => setShowSidebar(false)}
                onNewChat={createNewChat}
                onNavigate={path => {
                    navigate(path);
                    setShowSidebar(false);
                }}
                conversations={conversations}
                currentChatId={currentChatId}
                onSelectChat={selectChat}
                onRenameChat={renameChat}
                onDeleteChat={deleteChat}
                activePath={location.pathname}
            />

            <div
                className={`flex-1 flex flex-col relative min-w-0 transition-all duration-300 ${
                    showSidebar ? 'md:ml-[278px]' : 'md:ml-0'
                }`}
            >
                <Header
                    onOpenSidebar={() => setShowSidebar(true)}
                    showSidebar={showSidebar}
                    chat={location.pathname === '/' ? currentConversation : null}
                    onNewChat={createNewChat}
                    dark={dark}
                    onToggleTheme={() =>
                        setSettings(prev => ({ ...prev, theme: dark ? 'light' : 'dark' }))
                    }
                />

                <div
                    className="flex-1 flex flex-col overflow-hidden"
                    data-workspace={location.pathname === '/' ? 'chat' : 'tool'}
                >
                    <Routes>
                        <Route
                            path="/"
                            element={
                                <ChatArea
                                    key={currentChatId}
                                    regenerationFailed={failedRegeneration === currentChatId}
                                    messages={messages}
                                    isLoading={currentChatLoading}
                                    renderContent={renderContent}
                                    showWelcome={messages.length === 0}
                                    onQuickAction={handleQuickAction}
                                    onRegenerate={
                                        localMode || needsBackend || isLoading
                                            ? null
                                            : regenerateFrom
                                    }
                                    inputProps={{
                                        input,
                                        composer,
                                        needsBackend,
                                        localMode,
                                        onSettings: () => navigate('/settings'),
                                        setInput,
                                        isLoading: currentChatLoading,
                                        otherChatLoading: isLoading && !currentChatLoading,
                                        sendMessage,
                                        onFileUpload: files => {
                                            if (Array.isArray(files) && files.length > 0) {
                                                setPendingUploads(files);
                                            }
                                            navigate(featureRoutes.fileUpload);
                                        },

                                        onOpenVoiceMode: () => navigate(featureRoutes.voiceMode),
                                        models: MODELS,
                                        selectedModel,
                                        onModelChange: e => setSelectedModel(e.target.value),
                                    }}
                                />
                            }
                        />
                        <Route
                            path="/imagine"
                            element={
                                <Suspense fallback={<LoadingOverlay />}>
                                    <ImageGenerationPanel
                                        backendUrl={backendUrl}
                                        backendUnavailable={backendUnavailable}
                                        isOpen={true}
                                        onClose={() => navigate('/')}
                                    />
                                </Suspense>
                            }
                        />
                        <Route
                            path="/voice"
                            element={
                                <Suspense fallback={<LoadingOverlay />}>
                                    <AdvancedVoiceMode
                                        isOpen={true}
                                        onClose={() => navigate('/')}
                                        backendUrl={backendUrl}
                                    />
                                </Suspense>
                            }
                        />
                        <Route
                            path="/grokipedia"
                            element={
                                <Suspense fallback={<LoadingOverlay />}>
                                    <GrokipediaPanel
                                        isOpen={true}
                                        onClose={() => navigate('/')}
                                        backendUrl={backendUrl}
                                    />
                                </Suspense>
                            }
                        />
                        <Route
                            path="/ai-studio"
                            element={
                                <Suspense fallback={<LoadingOverlay />}>
                                    <UnifiedToolsPanel
                                        isOpen={true}
                                        onClose={() => navigate('/')}
                                        preferredLanguage={settings.language}
                                        backendUrl={backendUrl}
                                    />
                                </Suspense>
                            }
                        />
                        <Route
                            path="/files"
                            element={
                                <Suspense fallback={<LoadingOverlay />}>
                                    <FileUploadPanel
                                        isOpen={true}
                                        onClose={() => navigate('/')}
                                        backendUrl={backendUrl}
                                        initialFiles={pendingUploads}
                                        onInitialFilesConsumed={() => setPendingUploads([])}
                                        onFileProcess={results =>
                                            console.log('Files processed:', results)
                                        }
                                    />
                                </Suspense>
                            }
                        />
                        <Route
                            path="/speedtest"
                            element={
                                <Suspense fallback={<LoadingOverlay />}>
                                    <SpeedtestPanel
                                        isOpen={true}
                                        onClose={() => navigate('/')}
                                        backendUrl={backendUrl}
                                    />
                                </Suspense>
                            }
                        />
                        <Route
                            path="/tools/json"
                            element={
                                <Suspense fallback={<LoadingOverlay />}>
                                    <LocalJsonPanel />
                                </Suspense>
                            }
                        />
                        <Route
                            path="/settings"
                            element={
                                <Suspense fallback={<LoadingOverlay />}>
                                    <SettingsModal
                                        isOpen={true}
                                        onClose={() => navigate('/')}
                                        settings={settings}
                                        onSettingsChange={(key, value) =>
                                            setSettings(prev => ({ ...prev, [key]: value }))
                                        }
                                    />
                                </Suspense>
                            }
                        />
                    </Routes>
                </div>
            </div>
        </div>
    );
}

export default App;
