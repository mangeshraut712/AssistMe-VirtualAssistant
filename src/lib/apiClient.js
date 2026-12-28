import { localAppHeaders } from '../utils/urlSafety';
import { joinApiUrl } from './urls';

export { joinApiUrl };

export function createApiClient({ baseUrl = '' } = {}) {
    const buildUrl = path => joinApiUrl(baseUrl, path);

    const parseErrorMessage = payload => {
        if (!payload) return 'Request failed';
        if (typeof payload === 'string') return payload;
        if (Array.isArray(payload.detail)) {
            // FastAPI validation errors (422): [{ loc, msg, type }, ...]
            const messages = payload.detail
                .map(item =>
                    typeof item === 'string'
                        ? item
                        : item?.msg || item?.message || JSON.stringify(item)
                )
                .filter(Boolean);
            if (messages.length > 0) return messages.join('; ');
        } else if (payload.detail && typeof payload.detail === 'object') {
            return String(
                payload.detail.message || payload.detail.msg || JSON.stringify(payload.detail)
            );
        } else if (payload.detail) {
            return String(payload.detail);
        }
        if (payload.error) {
            return typeof payload.error === 'string'
                ? payload.error
                : String(payload.error.message || payload.error);
        }
        if (payload.message) return String(payload.message);
        return 'Request failed';
    };

    const normalizeChatTextResponse = payload => {
        if (!payload || typeof payload !== 'object') {
            return { response: '', usage: { tokens: 0 }, model: null };
        }

        if (payload.response !== undefined) {
            return payload;
        }

        if (Array.isArray(payload.choices) && payload.choices[0]?.message?.content !== undefined) {
            const content = String(payload.choices[0].message.content ?? '');
            const totalTokens = payload.usage?.total_tokens ?? payload.usage?.tokens ?? 0;
            return {
                response: content,
                usage: { tokens: totalTokens },
                model: payload.model ?? null,
                id: payload.id,
            };
        }

        return { response: '', usage: { tokens: 0 }, model: payload.model ?? null };
    };

    const readResponsePayload = async response => {
        const contentType = response.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
            return await response.json();
        }
        const text = await response.text();
        try {
            return JSON.parse(text);
        } catch {
            return text;
        }
    };

    const chatText = async ({
        messages,
        model,
        temperature,
        max_tokens,
        preferred_language,
        signal,
    } = {}) => {
        const response = await fetch(buildUrl('/api/chat/text'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...localAppHeaders(baseUrl) },
            body: JSON.stringify({
                messages,
                model,
                temperature,
                max_tokens,
                preferred_language,
            }),
            signal,
        });

        const payload = await readResponsePayload(response);

        if (!response.ok) {
            throw new Error(parseErrorMessage(payload));
        }

        if (payload && typeof payload === 'object' && payload.error) {
            throw new Error(parseErrorMessage(payload));
        }

        return normalizeChatTextResponse(payload);
    };

    const streamChat = async ({
        messages,
        model,
        temperature,
        max_tokens,
        preferred_language,
        onDelta,
        onMetadata,
        onDone,
        onError,
        signal,
    } = {}) => {
        const response = await fetch(buildUrl('/api/chat/stream'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...localAppHeaders(baseUrl) },
            body: JSON.stringify({
                messages,
                model,
                temperature,
                max_tokens,
                preferred_language,
            }),
            signal,
        });

        if (!response.ok) {
            const payload = await readResponsePayload(response).catch(() => null);
            throw new Error(parseErrorMessage(payload || response.statusText));
        }

        if (!response.body) {
            throw new Error('Streaming not supported by this response');
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();

        let buffer = '';
        let currentEvent = null;
        let trailingCR = false;

        const handleData = (eventName, data) => {
            if (!data || typeof data !== 'object') return;

            const event = eventName || null;

            if (event === 'delta' && data.content !== undefined) {
                onDelta && onDelta(String(data.content), data);
                return;
            }

            if (event === 'done') {
                onDone && onDone(data);
                return;
            }

            if (event === 'error') {
                onError && onError(data);
                return;
            }

            if (data.content !== undefined) {
                onDelta && onDelta(String(data.content), data);
                return;
            }

            if (data.metadata !== undefined) {
                onMetadata && onMetadata(data.metadata, data);
                return;
            }

            if (data.usage !== undefined && onMetadata) {
                onMetadata({ usage: data.usage, model: data.model, id: data.id }, data);
                return;
            }

            if (data.error !== undefined) {
                onError && onError(data.error);
                return;
            }

            if (data.message !== undefined && event === 'error') {
                onError && onError(data);
            }
        };

        const processLine = rawLine => {
            const line = rawLine.trimEnd();
            if (!line.trim()) {
                currentEvent = null;
                return;
            }

            if (line.startsWith('event:')) {
                currentEvent = line.slice('event:'.length).trim();
                return;
            }

            if (line.startsWith('data:')) {
                const jsonText = line.slice('data:'.length).trim();
                if (!jsonText || jsonText === '[DONE]') return;

                let data;
                try {
                    data = JSON.parse(jsonText);
                } catch {
                    return;
                }
                handleData(currentEvent, data);
            }
        };

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            const chunk = decoder.decode(value, { stream: true });
            if (!chunk) continue;
            // A split CRLF is one terminator. A second blank line would reset the event name.
            buffer += trailingCR && chunk.startsWith('\n') ? chunk.slice(1) : chunk;
            trailingCR = chunk.endsWith('\r');
            const lines = buffer.split(/\r\n|\r|\n/);
            buffer = lines.pop() || '';

            for (const rawLine of lines) {
                processLine(rawLine);
            }
        }

        buffer += decoder.decode();
        if (buffer) processLine(buffer);
    };

    return {
        chatText,
        streamChat,
    };
}
