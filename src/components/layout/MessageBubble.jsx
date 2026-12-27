/**
 * Enhanced MessageBubble Component with Framer Motion
 * Apple & Japanese design aesthetics
 *
 * Features:
 * - Smooth slide-in animations
 * - Interactive action buttons with hover effects
 * - Typing indicator animation
 * - Elegant metadata display
 */

import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    RefreshCw,
    Volume2,
    Copy,
    ArrowRight,
    Check,
    StopCircle,
    Clock,
    Cpu,
    Zap,
    Bot,
} from 'lucide-react';
import { cn, copyToClipboard } from '@/lib/utils';

// Animation variants
const messageVariants = {
    hidden: { opacity: 0, y: 20, scale: 0.95 },
    visible: {
        opacity: 1,
        y: 0,
        scale: 1,
        transition: {
            type: 'spring',
            stiffness: 400,
            damping: 30,
        },
    },
    exit: {
        opacity: 0,
        scale: 0.95,
        transition: { duration: 0.2 },
    },
};

const actionButtonVariants = {
    rest: { scale: 1 },
    hover: { scale: 1.1 },
    tap: { scale: 0.9 },
};

// Action button component
const ActionButton = ({ onClick, icon: Icon, title, isActive, activeColor = 'text-primary' }) => (
    <motion.button
        onClick={onClick}
        className={cn(
            'p-1.5 rounded-lg transition-colors',
            isActive
                ? activeColor
                : 'text-muted-foreground hover:text-foreground hover:bg-foreground/5'
        )}
        variants={actionButtonVariants}
        initial="rest"
        whileHover="hover"
        whileTap="tap"
        type="button"
        title={title}
        aria-label={title}
    >
        <Icon className="h-4 w-4" />
    </motion.button>
);

// Typing indicator component
const TypingIndicator = () => (
    <div className="flex items-center gap-1 py-2">
        {[0, 1, 2].map(i => (
            <motion.div
                key={i}
                className="h-2 w-2 rounded-full bg-muted-foreground/50"
                animate={{ y: [-2, 2, -2] }}
                transition={{
                    duration: 0.6,
                    repeat: Infinity,
                    delay: i * 0.1,
                }}
            />
        ))}
    </div>
);

// Metadata pill component
const MetadataPill = ({ icon: Icon, value, title }) => (
    <motion.span
        className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-foreground/5 text-muted-foreground"
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        title={title}
    >
        <Icon className="h-3 w-3" />
        <span className="text-[11px] font-medium">{value}</span>
    </motion.span>
);

// Browser speech has one queue shared by all message bubbles.
let stopActiveReadback = null;

const MessageBubble = ({ message, renderContent, onRegenerate, isLoading = false }) => {
    const isUser = message.role === 'user';
    const [copied, setCopied] = useState(false);
    const [isSpeaking, setIsSpeaking] = useState(false);

    const handleCopy = async () => {
        const ok = await copyToClipboard(message.content || '');
        if (!ok) return;
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const stopReadback = useRef(null);
    const previousContent = useRef(message.content);
    // More tokens can arrive while the user listens to the selected snapshot.
    const showActions = !isUser && Boolean(message.content) && !isLoading;
    useEffect(() => {
        return () => stopReadback.current?.();
    }, [message.id, showActions]);

    useEffect(() => {
        // Replies without IDs share an index. Only appending tokens keeps
        // the same reply when a stream updates that slot.
        if (typeof message.content !== 'string' || !message.content.startsWith(previousContent.current)) {
            stopReadback.current?.();
        }
        previousContent.current = message.content;
    }, [message.content]);

    const handleSpeak = () => {
        const speech = window.speechSynthesis;
        if (!speech || typeof message.content !== 'string') return;
        if (stopReadback.current) {
            stopReadback.current();
            return;
        }
        stopActiveReadback?.();
        const utterance = new SpeechSynthesisUtterance(message.content);
        const finish = () => {
            if (stopReadback.current !== stop) return;
            stopReadback.current = null;
            stopActiveReadback = null;
            setIsSpeaking(false);
        };
        const stop = () => {
            finish();
            speech.cancel();
        };
        utterance.onend = finish;
        utterance.onerror = finish;
        stopReadback.current = stop;
        stopActiveReadback = stop;
        setIsSpeaking(true);
        speech.speak(utterance);
    };

    // User message
    if (isUser) {
        return (
            <motion.div
                variants={messageVariants}
                initial="hidden"
                animate="visible"
                className="flex justify-end"
            >
                <motion.div
                    className={cn(
                        'max-w-[90%] sm:max-w-[85%] px-4 py-3 rounded-2xl',
                        'bg-primary text-primary-foreground',
                        'shadow-sm overflow-hidden'
                    )}
                    whileHover={{ scale: 1.01 }}
                >
                    <div className="flex items-start gap-2">
                        <div className="flex-1 min-w-0 text-sm sm:text-[15px] leading-relaxed whitespace-pre-wrap wrap-break-word">
                            {message.content}
                        </div>
                    </div>
                </motion.div>
            </motion.div>
        );
    }

    // Extract metadata
    const metadata = message.metadata || {};
    const latency = metadata.latency
        ? `${(metadata.latency / 1000).toFixed(2)}s`
        : message.latency
          ? `${message.latency.toFixed(1)}s`
          : null;
    const model = metadata.model || null;
    const tokens = metadata.usage?.total_tokens || null;
    const followUps = message.followUps || [];

    // Assistant message
    return (
        <motion.div
            variants={messageVariants}
            initial="hidden"
            animate="visible"
            className="flex justify-start w-full"
        >
            <div className="w-full max-w-3xl space-y-3">
                {/* Avatar & Content */}
                <div className="flex gap-3">
                    {/* AI Avatar */}
                    <motion.div
                        className={cn(
                            'shrink-0 h-8 w-8 rounded-xl',
                            'bg-linear-to-br from-primary/20 to-primary/10',
                            'flex items-center justify-center',
                            'shadow-xs border border-primary/20'
                        )}
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ type: 'spring', stiffness: 500, damping: 25 }}
                    >
                        <Bot className="h-4 w-4 text-primary" />
                    </motion.div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                        {isLoading ? (
                            <TypingIndicator />
                        ) : (
                            <div className="prose dark:prose-invert max-w-none text-foreground leading-relaxed">
                                {metadata.local ? (
                                    <div className="whitespace-pre-wrap wrap-anywhere">
                                        {message.content}
                                    </div>
                                ) : (
                                    renderContent(message.content)
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {/* Action Bar */}
                {showActions && (
                    <motion.div
                        className="flex items-center flex-wrap gap-3 pl-11"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.2 }}
                    >
                        {/* Actions */}
                        <div className="flex items-center gap-0.5 p-1 rounded-lg bg-foreground/3">
                            {onRegenerate && (
                                <ActionButton
                                    onClick={onRegenerate}
                                    icon={RefreshCw}
                                    title="Regenerate"
                                />
                            )}
                            <ActionButton
                                onClick={handleSpeak}
                                icon={isSpeaking ? StopCircle : Volume2}
                                title={isSpeaking ? 'Stop Speaking' : 'Read Aloud'}
                                isActive={isSpeaking}
                                activeColor="text-blue-500"
                            />
                            <ActionButton
                                onClick={handleCopy}
                                icon={copied ? Check : Copy}
                                title="Copy"
                                isActive={copied}
                                activeColor="text-green-500"
                            />
                        </div>

                        {/* Metadata */}
                        <AnimatePresence>
                            {(latency || model || tokens) && (
                                <motion.div
                                    className="flex items-center gap-2 ml-auto"
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    exit={{ opacity: 0 }}
                                >
                                    {model && (
                                        <MetadataPill
                                            icon={Cpu}
                                            value={model.split('/').pop()}
                                            title="Model"
                                        />
                                    )}
                                    {latency && (
                                        <MetadataPill
                                            icon={Clock}
                                            value={latency}
                                            title="Response Time"
                                        />
                                    )}
                                    {tokens && (
                                        <MetadataPill
                                            icon={Zap}
                                            value={`${tokens} tokens`}
                                            title="Total Tokens"
                                        />
                                    )}
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </motion.div>
                )}

                {/* Follow-up Questions */}
                <AnimatePresence>
                    {followUps.length > 0 && (
                        <motion.div
                            className="space-y-1.5 pl-11 pt-2"
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                        >
                            <p className="text-xs text-muted-foreground font-medium mb-2">
                                Related questions
                            </p>
                            {followUps.map((question, idx) => (
                                <motion.button
                                    key={idx}
                                    className={cn(
                                        'flex items-center gap-2 w-full p-2.5 text-left',
                                        'text-muted-foreground hover:text-foreground',
                                        'hover:bg-foreground/5 rounded-xl transition-all group'
                                    )}
                                    initial={{ opacity: 0, x: -10 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    transition={{ delay: idx * 0.05 }}
                                    whileHover={{ x: 4 }}
                                >
                                    <ArrowRight className="h-4 w-4 text-muted-foreground/50 group-hover:text-primary transition-colors" />
                                    <span className="text-sm font-medium">{question}</span>
                                </motion.button>
                            ))}
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </motion.div>
    );
};

export default React.memo(MessageBubble);
