import { formatJson } from './formatJson';

export const LOCAL_MODEL = 'local-tools';

export const localTools = [
    {
        title: 'Summarize',
        sample: 'Our community garden opens on Saturday. The garden has twelve raised beds for vegetables. The library supplied seeds. Volunteers will water the garden on weekdays. Bring gloves.',
    },
    {
        title: 'Checklist',
        sample: 'Book the train, pack a raincoat, charge the camera',
    },
    {
        title: 'Count words',
        sample: 'The last ferry crosses the lake just before sunset.',
    },
    {
        title: 'Format JSON',
        sample: '{"trip":"Lakeside","days":3,"gear":["tent","compass"]}',
    },
];

export function parseTool(text) {
    const separator = text.indexOf(':');
    const title = text.slice(0, separator).trim().toLowerCase();
    const tool = separator < 0 ? null : localTools.find(item => item.title.toLowerCase() === title);
    return { tool, body: tool ? text.slice(separator + 1).trim() : text.trim() };
}

function words(text) {
    return text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’]*/gu) || [];
}

// Rank sentences by repeated terms, then restore the selected sentences to source order.
function highlights(text) {
    // A straight quote after a stop closes only a matching open quote.
    // Keep opening marks with the next sentence, even without spaces.
    const openQuotes = new Set();
    const marked = text.replace(/[。！？।॥]+[\p{Pe}\p{Pf}"']*|["']/gu, (token, index) => {
        if (token === '"' || token === "'") {
            if (token === "'" && /[\p{L}\p{N}]/u.test(text[index - 1] ?? '') &&
                /[\p{L}\p{N}]/u.test(text[index + 1] ?? '')) return token;
            if (!openQuotes.delete(token)) openQuotes.add(token);
            return token;
        }
        const end = token.search(/["']/u);
        if (end < 0) return token + '\n';
        for (let i = end; i < token.length; i++) {
            const mark = token[i];
            if (mark !== '"' && mark !== "'") continue;
            if (!openQuotes.delete(mark)) {
                // The match may also contain a nested opener for the next sentence.
                for (const opener of token.slice(i)) {
                    if (opener === '"' || opener === "'") openQuotes.add(opener);
                }
                return token.slice(0, i) + '\n' + token.slice(i);
            }
        }
        return token + '\n';
    });
    const sentences = marked
        .split(/(?<=[.!?])\s+|\n+/u)
        .map(line => line.trim())
        .filter(Boolean);
    const vocabulary = sentences.map(line => new Set(words(line).filter(word => word.length > 3)));
    const counts = new Map();
    for (const terms of vocabulary) {
        for (const term of terms) counts.set(term, (counts.get(term) || 0) + 1);
    }
    const ranked = vocabulary.map((terms, index) => {
        let score = 0;
        for (const term of terms) score += counts.get(term) - 1;
        return { index, score: score / Math.sqrt(terms.size || 1) };
    });
    return ranked
        .sort((a, b) => b.score - a.score)
        .slice(0, Math.min(3, Math.ceil(sentences.length / 2)))
        .sort((a, b) => a.index - b.index)
        .map(({ index }) => '• ' + sentences[index])
        .join('\n');
}

export function runLocalTool(message) {
    const { tool, body } = parseTool(message);
    if (!tool) {
        return 'Local tools work on text in this browser. Start with Summarize:, Checklist:, Count words: or Format JSON: followed by your text.\n\nFor open-ended questions, choose an AI model and connect a backend in Settings.';
    }
    if (!body) return `Add your text after “${tool.title}:” and send it again.`;
    switch (tool.title) {
        case 'Summarize':
            return 'Key sentences\n\n' + highlights(body);
        case 'Checklist': {
            const items = body
                .split(body.includes('\n') ? /\n+/ : /[,;]/)
                .map(line => line.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, ''))
                .filter(Boolean);
            return items.length
                ? items.map(item => '☐ ' + item).join('\n')
                : 'Add one task per line.';
        }
        case 'Count words': {
            const count = words(body).length;
            const characters = Array.from(body).length;
            return `${count} word${count === 1 ? '' : 's'} · ${characters} character${characters === 1 ? '' : 's'}\nEstimated reading time at 200 words per minute: ${Math.ceil(count / 200)} min`;
        }
        case 'Format JSON':
            try {
                return formatJson(body);
            } catch (error) {
                return error instanceof RangeError
                    ? error.message
                    : 'Invalid JSON. Check your quotes, commas and brackets.';
            }
    }
}
