import Landscape from './Landscape';
import { useRef, useEffect, useState } from 'react';
import {
    Image as ImageIcon,
    PenTool,
    Lightbulb,
    Search,
    Code2,
    FileText,
    ChevronDown,
    ListChecks,
    Braces,
    WholeWord,
} from 'lucide-react';
import { localTools, parseTool } from '@/lib/localTools';
import InputArea from './InputArea';
import Mark from './Mark';
import MessageBubble from './MessageBubble';

const aiIdeas = [
    { icon: PenTool, title: 'Help me write', text: 'Draft a short, friendly email about ' },
    { icon: Code2, title: 'Write code', text: 'Write and explain a function that can ' },
    { icon: Lightbulb, title: 'Brainstorm', text: 'Suggest five different approaches to ' },
    { icon: Search, title: 'Research', text: 'What are the key questions to investigate about ' },
    { icon: FileText, title: 'Summarize', text: 'Summarize the key points in this text:\n' },
    { icon: ImageIcon, title: 'Create an image', key: 'imageGen' },
];
const localIcons = new Map([
    ['Summarize', FileText],
    ['Checklist', ListChecks],
    ['Count words', WholeWord],
    ['Format JSON', Braces],
]);

function Suggestions({ input, localMode, onQuickAction }) {
    const actions = localMode ? localTools : aiIdeas;
    function choose(action) {
        if (action.key) return onQuickAction(action);
        if (!localMode) {
            const prefix = aiIdeas.find(idea => idea.text && input.startsWith(idea.text))?.text;
            const draft = prefix ? input.slice(prefix.length) : input;
            return onQuickAction({ text: action.text + draft });
        }
        const { body, tool } = parseTool(input);
        const draft = body === tool?.sample ? '' : body;
        const prefix = action.title + ': ';
        onQuickAction({
            text: prefix + (draft || action.sample),
            selection: draft ? undefined : prefix.length,
        });
    }

    return (
        <div className="suggestions">
            {actions.map(action => {
                const Icon = action.icon || localIcons.get(action.title) || FileText;
                return (
                    <button key={action.title} onClick={() => choose(action)}>
                        <Icon size={17} />
                        {action.title}
                    </button>
                );
            })}
        </div>
    );
}

function distanceToLatest(node) {
    return node.scrollHeight - node.scrollTop - node.clientHeight;
}

function replyStatus(isLoading, latest) {
    if (isLoading) return 'Generating reply…';
    if (latest?.role !== 'assistant' || latest.metadata?.local) return '';
    return latest.metadata?.failed ? 'Reply failed.' : 'Reply ready.';
}

export default function ChatArea({
    messages,
    isLoading,
    renderContent,
    showWelcome,
    onQuickAction,
    onRegenerate,
    regenerationFailed,
    inputProps,
}) {
    const scrollContainer = useRef(null);
    const followLatest = useRef(true);
    const [showScrollButton, setShowScrollButton] = useState(false);
    const local = inputProps.localMode;
    const latest = messages.at(-1);
    // ChatArea is keyed by conversation. Existing history is not a new announcement.
    const [initialReply] = useState(() => (isLoading ? null : latest));

    useEffect(() => {
        const node = scrollContainer.current;
        if (!node) return;
        if (followLatest.current) node.scrollTop = node.scrollHeight;
        setShowScrollButton(distanceToLatest(node) > 100);
    }, [messages]);

    function jumpToLatest() {
        const node = scrollContainer.current;
        followLatest.current = true;
        node.scrollTop = node.scrollHeight;
        setShowScrollButton(false);
    }

    const shortcuts = (
        <Suggestions input={inputProps.input} localMode={local} onQuickAction={onQuickAction} />
    );
    if (showWelcome) {
        return (
            <main className="welcome">
                <div className="welcome-content">
                    <div className="desk-label">
                        <Mark size={30} />
                        {local ? 'Local workspace' : 'Chat workspace'}
                    </div>
                    <h1>
                        {local ? <>Choose a <em>tool.</em></> : <>Start a <em>conversation.</em></>}
                    </h1>
                    {local && shortcuts}
                    <InputArea {...inputProps} />
                    {!local && shortcuts}
                    {local && (
                        <p className="mt-5 text-center text-[13px] text-muted-foreground">
                            Tools run locally. Select an AI model to chat.
                        </p>
                    )}
                </div>
                <Landscape />
            </main>
        );
    }

    return (
        <main className="flex flex-col h-full">
            {regenerationFailed && onRegenerate && (
                <p role="alert" className="px-4 py-2 text-center">
                    Could not replace the reply. Your conversation is unchanged. Select Regenerate
                    to try again.
                </p>
            )}
            <div className="flex-1 min-h-0 relative">
                <div
                    ref={scrollContainer}
                    role="log"
                    aria-label="Messages"
                    aria-live={isLoading ? 'off' : 'polite'}
                    aria-busy={isLoading}
                    className="h-full overflow-y-auto overscroll-contain"
                    onScroll={event => {
                        const distance = distanceToLatest(event.currentTarget);
                        followLatest.current = distance <= 2;
                        setShowScrollButton(distance > 100);
                    }}
                >
                    <div className="w-full max-w-[810px] mx-auto px-4 sm:px-6 space-y-6 py-6">
                        {messages.map((msg, idx) => (
                            <MessageBubble
                                key={msg.id || idx}
                                message={msg}
                                renderContent={renderContent}
                                isLoading={isLoading && idx === messages.length - 1 && !msg.content}
                                onRegenerate={
                                    onRegenerate && msg.role === 'assistant' && !msg.metadata?.local
                                        ? () => onRegenerate(idx)
                                        : undefined
                                }
                            />
                        ))}
                    </div>
                </div>
                <span role="status" className="sr-only">
                    {!regenerationFailed && latest !== initialReply && replyStatus(isLoading, latest)}
                </span>
                {showScrollButton && (
                    <button
                        aria-label="Scroll to latest messages"
                        className="absolute bottom-4 left-1/2 -translate-x-1/2 p-2 rounded-full bg-card border shadow-sm"
                        onClick={jumpToLatest}
                    >
                        <ChevronDown size={20} />
                    </button>
                )}
            </div>
            <div className="shrink-0 w-full max-w-[810px] mx-auto px-4 sm:px-6 pb-5 safe-area-bottom">
                {local && <div className="local-toolbar">{shortcuts}</div>}
                <InputArea {...inputProps} />
            </div>
        </main>
    );
}
