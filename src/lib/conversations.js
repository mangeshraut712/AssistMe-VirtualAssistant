const DEFAULT_TITLE = 'New Chat';

function sanitizeMessage(message) {
    if (!message || typeof message !== 'object') return null;
    if (typeof message.role !== 'string' || typeof message.content !== 'string') return null;
    return {
        role: message.role,
        content: message.content,
        ...(message.metadata && typeof message.metadata === 'object'
            ? { metadata: message.metadata }
            : {}),
        ...(Array.isArray(message.followUps) ? { followUps: message.followUps } : {}),
    };
}

function sanitizeConversation(conversation, index, reserved) {
    if (!conversation || typeof conversation !== 'object') return null;
    // Preserve the old positional fallback if it does not claim an explicit ID.
    const id = Number.isFinite(conversation.id)
        ? conversation.id
        : reserved.has(index + 1)
          ? null
          : index + 1;
    const title =
        typeof conversation.title === 'string' && conversation.title.trim()
            ? conversation.title
            : DEFAULT_TITLE;
    const messages = Array.isArray(conversation.messages)
        ? conversation.messages.map(sanitizeMessage).filter(Boolean)
        : [];
    return { id, title, messages };
}

function parseHistory(saved) {
    try {
        if (!saved) return null;
        const parsed = JSON.parse(saved);
        if (!Array.isArray(parsed)) return null;
        // Both the initial load and saveHistory must repair the same rows identically.
        const reserved = new Set(parsed.map(row => row?.id).filter(Number.isFinite));
        const conversations = parsed
            .map((row, index) => sanitizeConversation(row, index, reserved))
            .filter(Boolean);
        const seen = new Set();
        let nextId = parsed.length + 1;
        for (const chat of conversations) {
            if (chat.id === null || seen.has(chat.id)) {
                while (reserved.has(nextId)) nextId++;
                chat.id = nextId++;
            }
            seen.add(chat.id);
        }
        return conversations.length > 0 ? conversations : null;
    } catch {
        return null;
    }
}

export function loadStoredConversations(storage) {
    try {
        return parseHistory((storage ?? globalThis.localStorage)?.getItem('conversations'));
    } catch {
        return null;
    }
}

// The editor replaces changed objects and retains the rest by reference.
// Compare against this tab's last successful save, never against a foreign snapshot.
export function saveHistory(storage, previous, current, pendingRenames) {
    // Let blocked reads propagate. An unreadable history is not an empty one.
    const latest = parseHistory(storage.getItem('conversations')) ?? [];
    if (previous === current) return latest;

    const before = new Map(previous.map(chat => [chat.id, chat]));
    const after = new Map(current.map(chat => [chat.id, chat]));
    const storedIds = new Set(latest.map(chat => chat.id));
    const merged = current.filter(chat => {
        if (storedIds.has(chat.id)) return false;
        const old = before.get(chat.id);
        // Preserve new messages but don't restore unrelated, remotely deleted chats.
        return !old || old.messages !== chat.messages;
    });
    for (const saved of latest) {
        const old = before.get(saved.id);
        const local = after.get(saved.id);
        if (!old) {
            merged.push(saved);
        } else if (local) {
            // A first message can suggest a title, but a user rename takes priority.
            const autoTitle = old.title === DEFAULT_TITLE && saved.title === DEFAULT_TITLE;
            const changedTitle = local.title !== old.title && pendingRenames.has(saved.id);
            merged.push({
                ...saved,
                title: changedTitle || autoTitle ? local.title : saved.title,
                messages: old.messages === local.messages ? saved.messages : local.messages,
            });
        }
    }
    storage.setItem('conversations', JSON.stringify(merged));
    return merged;
}

export function createInitialChatState(storage, now = Date.now()) {
    const stored = loadStoredConversations(storage);
    const conversations = stored || [{ id: now, title: DEFAULT_TITLE, messages: [] }];
    let currentChatId = conversations[0].id;
    try {
        const store = storage ?? globalThis.localStorage;
        const saved = store?.getItem('currentChatId');
        if (saved) {
            const id = Number(saved);
            if (Number.isFinite(id) && conversations.some(conversation => conversation.id === id)) {
                currentChatId = id;
            }
        }
    } catch {
        currentChatId = conversations[0].id;
    }
    return { conversations, currentChatId, savedConversations: stored ?? [] };
}

/**
 * Drop an assistant reply and everything after it so the preceding user turn
 * can be sent again. Returns null when that index is not an assistant reply
 * with a user message before it.
 */
export function trimForRegenerate(messages, index) {
    if (!Array.isArray(messages) || !Number.isInteger(index)) return null;
    if (index < 0 || index >= messages.length) return null;
    if (messages[index]?.role !== 'assistant') return null;
    const trimmed = messages.slice(0, index);
    if (!trimmed.some(message => message.role === 'user' && message.content.trim())) return null;
    return trimmed;
}
