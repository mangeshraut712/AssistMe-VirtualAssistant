/**
 * Enhanced InputArea Component with Framer Motion
 * Apple-style input with smooth animations and glass effect
 */

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Paperclip,
    ChevronDown,
    Mic,
    Loader2,
    Sparkles,
    X,
    FileText,
    AudioLines,
    ArrowUp,
} from 'lucide-react';
import { LOCAL_MODEL } from '@/lib/localTools';
import { cn } from '@/lib/utils';

// File chip animation variants
const fileChipVariants = {
    hidden: { opacity: 0, scale: 0.8, y: 10 },
    visible: {
        opacity: 1,
        scale: 1,
        y: 0,
        transition: { type: 'spring', stiffness: 400, damping: 25 },
    },
    exit: {
        opacity: 0,
        scale: 0.8,
        transition: { duration: 0.15 },
    },
};

// Listening pulse animation

const InputArea = ({
    input,
    setInput,
    isLoading,
    otherChatLoading = false,
    sendMessage,
    onFileUpload,
    onOpenVoiceMode,
    composer,
    localMode,
    needsBackend,
    onSettings,
    models = [],
    selectedModel,
    onModelChange,
}) => {
    const [isListening, setIsListening] = useState(false);
    const [uploadedFiles, setUploadedFiles] = useState([]);
    const [isFocused, setIsFocused] = useState(false);
    const recognitionRef = useRef(null);
    const recognitionStarted = useRef(false);
    const [localTurn, setLocalTurn] = useState(0);
    const ownRef = useRef(null);
    const textareaRef = composer || ownRef;
    const silenceTimerRef = useRef(null);

    useEffect(() => {
        if (isLoading) return;
        if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
            const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            const recognition = new SpeechRecognition();
            recognitionRef.current = recognition;
            recognition.continuous = true;
            recognition.interimResults = true;

            const resetSilenceTimer = () => {
                if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
                silenceTimerRef.current = setTimeout(() => {
                    if (recognitionRef.current === recognition) {
                        recognition.stop();
                        setIsListening(false);
                    }
                }, 3000);
            };

            recognition.onstart = () => resetSilenceTimer();

            recognition.onresult = event => {
                if (recognitionRef.current !== recognition) return;
                resetSilenceTimer();
                let transcript = '';
                for (let i = event.resultIndex; i < event.results.length; i++) {
                    if (event.results[i].isFinal) {
                        transcript += event.results[i][0].transcript + ' ';
                    }
                }
                if (transcript) {
                    setInput(prev => prev + transcript);
                }
            };

            recognition.onerror = () => {
                setIsListening(false);
                if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
            };

            recognition.onend = () => {
                setIsListening(false);
                if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
            };
            return () => {
                recognitionStarted.current = false;
                recognitionRef.current = null;
                setIsListening(false);
                clearTimeout(silenceTimerRef.current);
                recognition.onresult = null;
                recognition.onend = null;
                recognition.onerror = null;
                recognition.onstart = null;
                recognition.abort?.();
            };
        }
    }, [setInput, isLoading, localTurn]);

    // Auto-resize textarea
    useEffect(() => {
        if (textareaRef.current) {
            textareaRef.current.style.height = 'auto';
            textareaRef.current.style.height =
                Math.min(textareaRef.current.scrollHeight, 200) + 'px';
        }
    }, [input, textareaRef]);

    const toggleListening = () => {
        if (isListening) {
            recognitionRef.current?.stop();
            setIsListening(false);
        } else {
            if (recognitionRef.current) {
                recognitionRef.current.start();
                recognitionStarted.current = true;
                setIsListening(true);
            } else {
                alert('Speech recognition is not supported in this browser.');
            }
        }
    };

    const handleFileUpload = e => {
        const files = Array.from(e.target.files || []);
        setUploadedFiles(prev => [...prev, ...files]);
        if (onFileUpload) {
            onFileUpload(files);
        }
    };

    const removeFile = index => {
        setUploadedFiles(prev => prev.filter((_, i) => i !== index));
    };

    const sendPaused = needsBackend || isLoading || otherChatLoading;
    const pauseHint = otherChatLoading ? 'chat-send-paused' : undefined;
    const handleSubmit = () => {
        if (sendPaused) return;
        if (input.trim()) {
            // Local tools finish synchronously, without a loading transition.
            // A stopped recognizer can still deliver its final transcript.
            if (localMode && recognitionStarted.current) setLocalTurn(turn => turn + 1);
            sendMessage(input);
            return;
        }
        if (uploadedFiles.length > 0) {
            onFileUpload?.(uploadedFiles);
        }
    };

    return (
        <div className="w-full mx-auto">
            {/* Uploaded Files Preview */}
            <AnimatePresence>
                {uploadedFiles.length > 0 && (
                    <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="mb-3 flex flex-wrap gap-2 px-2"
                    >
                        {uploadedFiles.map((file, index) => (
                            <motion.div
                                key={`${file.name}-${index}`}
                                variants={fileChipVariants}
                                initial="hidden"
                                animate="visible"
                                exit="exit"
                                className={cn(
                                    'flex items-center gap-2 px-3 py-2 rounded-xl text-sm',
                                    'bg-primary/10 border border-primary/20',
                                    'shadow-xs'
                                )}
                            >
                                <FileText className="h-4 w-4 text-primary" />
                                <span className="font-medium truncate max-w-[150px]">
                                    {file.name}
                                </span>
                                <motion.button
                                    type="button"
                                    onClick={() => removeFile(index)}
                                    aria-label={`Remove ${file.name}`}
                                    className="p-0.5 hover:bg-primary/20 rounded-full transition-colors"
                                    whileHover={{ scale: 1.1 }}
                                    whileTap={{ scale: 0.9 }}
                                >
                                    <X className="h-3 w-3 text-primary" />
                                </motion.button>
                            </motion.div>
                        ))}
                    </motion.div>
                )}
            </AnimatePresence>

            <div className={cn('composer', isFocused && 'composer-focused')}>
                {/* Listening Indicator */}
                <AnimatePresence>
                    {isListening && (
                        <motion.div
                            initial={{ opacity: 0, y: -10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -10 }}
                            className="absolute -top-2 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-1 rounded-full bg-red-500 text-white text-xs font-medium shadow-lg"
                        >
                            <motion.div
                                className="h-2 w-2 rounded-full bg-white"
                                animate={{ scale: [1, 1.3, 1], opacity: [1, 0.5, 1] }}
                                transition={{ duration: 1, repeat: Infinity }}
                            />
                            Listening...
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* Text Input - Compact */}
                <div className="flex-1">
                    <textarea
                        id="chat-input"
                        name="message"
                        ref={textareaRef}
                        value={input}
                        onChange={e => setInput(e.target.value)}
                        onFocus={() => setIsFocused(true)}
                        onBlur={() => setIsFocused(false)}
                        onKeyDown={e => {
                            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                                e.preventDefault();
                                handleSubmit();
                            }
                        }}
                        placeholder={
                            localMode ? 'Pick a tool or paste your text…' : 'Message AssistMe…'
                        }
                        aria-label="Message"
                        aria-describedby={pauseHint}
                        className={cn(
                            'w-full bg-transparent focus:outline-hidden resize-none',
                            'text-base leading-relaxed',
                            'placeholder:text-muted-foreground/60'
                        )}
                        disabled={isLoading}
                        rows={1}
                        style={{ minHeight: '42px', maxHeight: 'min(140px, 25dvh)' }}
                        autoComplete="off"
                    />
                </div>

                {/* Bottom Row: Actions - Compact */}
                <div className="flex items-center justify-between mt-2">
                    {/* Left: File Upload & Model Selector */}
                    <div className="flex items-center min-w-0 gap-1">
                        {/* File Upload */}
                        <motion.label
                            aria-label="Attach files"
                            className={cn(
                                'p-2 rounded-xl cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-primary',
                                'text-muted-foreground hover:text-foreground',
                                'hover:bg-foreground/5'
                            )}
                            whileHover={{ scale: 1.05 }}
                            whileTap={{ scale: 0.95 }}
                        >
                            <Paperclip className="h-5 w-5" />
                            <input
                                id="file-upload"
                                name="file-upload"
                                aria-label="Attach files"
                                type="file"
                                multiple
                                onChange={handleFileUpload}
                                className="sr-only"
                                accept=".txt,.pdf,.doc,.docx,.md"
                            />
                        </motion.label>

                        {/* Model Selector */}
                        {models.length > 0 && (
                            <div className="relative flex items-center min-w-0">
                                <Sparkles className="absolute left-2.5 h-3.5 w-3.5 text-primary pointer-events-none" />
                                <select
                                    value={selectedModel}
                                    onChange={onModelChange}
                                    aria-label="Model"
                                    className={cn(
                                        'appearance-none bg-foreground/5 hover:bg-foreground/10',
                                        'pl-8 pr-7 py-1.5 rounded-xl',
                                        'text-xs font-medium transition-colors',
                                        'cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-primary/20',
                                        localMode ? 'w-[136px]' : 'w-[185px]',
                                        'min-w-0 truncate'
                                    )}
                                >
                                    {models.some(m => m.id === LOCAL_MODEL) && (
                                        <option value={LOCAL_MODEL}>Local tools</option>
                                    )}
                                    <optgroup label="Free Models">
                                        {models
                                            .filter(m => m.free)
                                            .map(m => (
                                                <option key={m.id} value={m.id}>
                                                    {m.name
                                                        .replace(' (Free)', '')
                                                        .replace('Google: ', '')
                                                        .replace('xAI: ', '')
                                                        .replace('Meta ', '')
                                                        .replace('NVIDIA ', '')}
                                                </option>
                                            ))}
                                    </optgroup>
                                    <optgroup label="Premium Models">
                                        {models
                                            .filter(m => !m.free && m.id !== LOCAL_MODEL)
                                            .map(m => (
                                                <option key={m.id} value={m.id}>
                                                    {m.name}
                                                </option>
                                            ))}
                                    </optgroup>
                                </select>
                                <ChevronDown className="absolute right-2 h-3 w-3 text-muted-foreground pointer-events-none" />
                            </div>
                        )}
                    </div>

                    {/* Right: Voice & Send */}
                    <div className="flex items-center shrink-0 sm:gap-1">
                        {/* Voice Mode - Larger touch target on mobile */}
                        <motion.button
                            onClick={onOpenVoiceMode}
                            disabled={isLoading}
                            className={cn(
                                'p-2.5 sm:p-2 rounded-xl transition-colors',
                                'text-muted-foreground hover:text-foreground hover:bg-foreground/5',
                                'min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center'
                            )}
                            whileHover={{ scale: 1.05 }}
                            whileTap={{ scale: 0.95 }}
                            type="button"
                            title="Advanced Voice Mode"
                            aria-label="Advanced Voice Mode"
                        >
                            <AudioLines className="h-5 w-5" />
                        </motion.button>

                        {/* Dictation - Larger touch target on mobile */}
                        <motion.button
                            onClick={toggleListening}
                            disabled={isLoading}
                            className={cn(
                                'p-2.5 sm:p-2 rounded-xl transition-colors',
                                'min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center',
                                isListening
                                    ? 'text-red-500 bg-red-500/10'
                                    : 'text-muted-foreground hover:text-foreground hover:bg-foreground/5'
                            )}
                            whileHover={{ scale: 1.05 }}
                            whileTap={{ scale: 0.95 }}
                            animate={isListening ? { scale: [1, 1.05, 1] } : {}}
                            transition={{ duration: 1, repeat: isListening ? Infinity : 0 }}
                            type="button"
                            title={isListening ? 'Stop Dictation' : 'Start Dictation'}
                            aria-label={isListening ? 'Stop Dictation' : 'Start Dictation'}
                        >
                            <Mic className={cn('h-5 w-5', isListening && 'fill-current')} />
                        </motion.button>

                        {/* Send Button - Larger on mobile */}
                        <motion.button
                            onClick={handleSubmit}
                            disabled={sendPaused || (!input.trim() && uploadedFiles.length === 0)}
                            className={cn(
                                'size-11 flex items-center justify-center rounded-full transition-all ml-1',
                                'bg-primary text-primary-foreground hover:shadow-md disabled:opacity-55 disabled:cursor-not-allowed'
                            )}
                            type="button"
                            aria-label="Send message"
                            aria-describedby={pauseHint}
                            whileHover={input.trim() ? { scale: 1.05 } : {}}
                            whileTap={input.trim() ? { scale: 0.95 } : {}}
                        >
                            {isLoading ? (
                                <motion.div
                                    animate={{ rotate: 360 }}
                                    transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                                >
                                    <Loader2 className="h-5 w-5" />
                                </motion.div>
                            ) : (
                                <ArrowUp className="h-5 w-5" />
                            )}
                        </motion.button>
                    </div>
                </div>
            </div>
            {otherChatLoading && (
                <p id={pauseHint} className="mt-3 text-sm text-center text-muted-foreground">
                    Another chat is receiving a reply. You can draft here and send when it finishes.
                </p>
            )}
            {needsBackend && (
                <p role="status" className="mt-3 text-sm text-center">
                    AI replies need a backend.{' '}
                    <button className="text-primary font-semibold underline" onClick={onSettings}>
                        Open Settings
                    </button>{' '}
                    or select Local tools.
                </p>
            )}
        </div>
    );
};

export default InputArea;
