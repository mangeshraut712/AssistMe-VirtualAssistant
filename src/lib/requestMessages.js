// TextChatRequest limits each request to 100 messages. Keep saved history intact.
export function requestMessages(history) {
    const eligible = history.filter(
        msg =>
            typeof msg?.content === 'string' &&
            !msg.metadata?.local &&
            !msg.metadata?.failed &&
            msg.content.trim()
    );
    let start = Math.max(0, eligible.length - 100);
    // If the limit cut a turn in half, skip the orphaned reply.
    if (start > 0) {
        while (start < eligible.length && eligible[start].role !== 'user') start++;
    }
    return eligible.slice(start).map(({ role, content }) => ({ role, content }));
}
