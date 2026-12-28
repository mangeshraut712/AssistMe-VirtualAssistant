import { describe, expect, it } from 'vitest';
import {
    createInitialChatState,
    loadStoredConversations,
    trimForRegenerate,
} from './conversations';

function memoryStorage(initial = {}) {
    const values = new Map(Object.entries(initial));
    return {
        getItem(key) {
            return values.has(key) ? values.get(key) : null;
        },
        setItem(key, value) {
            values.set(key, String(value));
        },
    };
}

describe('loadStoredConversations', () => {
    it('returns null for corrupt or non-array storage instead of throwing', () => {
        expect(loadStoredConversations(memoryStorage({ conversations: '{not-json' }))).toBeNull();
        expect(loadStoredConversations(memoryStorage({ conversations: '{"id":1}' }))).toBeNull();
        expect(loadStoredConversations(memoryStorage())).toBeNull();
    });

    it('drops messages that are not role/content pairs', () => {
        const storage = memoryStorage({
            conversations: JSON.stringify([
                {
                    id: 4,
                    title: 'Kept',
                    messages: [{ role: 'user', content: 'hi' }, { content: 'no role' }, null],
                },
            ]),
        });
        expect(loadStoredConversations(storage)).toEqual([
            { id: 4, title: 'Kept', messages: [{ role: 'user', content: 'hi' }] },
        ]);
    });
});

describe('createInitialChatState', () => {
    it('ignores a stored chat id that is not a finite id in the list', () => {
        const storage = memoryStorage({
            conversations: JSON.stringify([{ id: 7, title: 'Only', messages: [] }]),
            currentChatId: 'nope',
        });
        expect(createInitialChatState(storage, 99).currentChatId).toBe(7);
    });
});

describe('trimForRegenerate', () => {
    it('keeps the user turn before the selected assistant reply', () => {
        const messages = [
            { role: 'user', content: 'first' },
            { role: 'assistant', content: 'answer' },
            { role: 'user', content: 'second' },
        ];
        expect(trimForRegenerate(messages, 1)).toEqual([{ role: 'user', content: 'first' }]);
        expect(trimForRegenerate(messages, 0)).toBeNull();
        expect(trimForRegenerate(messages, 3)).toBeNull();
    });
});

describe('blocked localStorage access', () => {
    it('degrades when merely reading localStorage throws', () => {
        const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
        Object.defineProperty(globalThis, 'localStorage', {
            configurable: true,
            get() {
                throw new DOMException('Access denied', 'SecurityError');
            },
        });
        try {
            expect(loadStoredConversations()).toBeNull();
            expect(createInitialChatState(undefined, 42)).toEqual({
                conversations: [{ id: 42, title: 'New Chat', messages: [] }],
                currentChatId: 42,
                savedConversations: [],
            });
        } finally {
            if (previous) {
                Object.defineProperty(globalThis, 'localStorage', previous);
            } else {
                delete globalThis.localStorage;
            }
        }
    });
});

it('reserves later explicit IDs and keeps repaired IDs stable across reads', () => {
    const storage = memoryStorage({
        conversations: JSON.stringify([{ title: 'Missing' }, { id: 1 }, { id: 1 }, { id: 3 }]),
        currentChatId: '1',
    });
    const state = createInitialChatState(storage);
    const ids = state.conversations.map(chat => chat.id);
    expect(new Set(ids).size).toBe(4);
    expect(ids[1]).toBe(1);
    expect(ids[3]).toBe(3);
    expect(state.currentChatId).toBe(ids[1]);
    expect(loadStoredConversations(storage)).toEqual(state.conversations);
});

it('keeps the previous positional ID when it is available and selected', () => {
    const storage = memoryStorage({
        conversations: JSON.stringify([{ id: 90 }, null, { title: 'Selected' }]),
        currentChatId: '3',
    });
    const state = createInitialChatState(storage);
    expect(state.currentChatId).toBe(3);
    expect(state.conversations[1].id).toBe(3);
});
