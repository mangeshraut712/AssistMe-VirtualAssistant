import DOMPurify from 'dompurify';

function escapeHtml(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function headingId(text) {
    const id = text
        .toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
        .replace(/^-|-$/g, '');
    return id || 'section';
}

/**
 * Anchor id for a heading's raw markdown text, identical to the id that
 * renderGrokipediaMarkdown puts on the rendered heading (it slugs the escaped text).
 */
export function tocHeadingId(title) {
    return headingId(escapeHtml(title));
}

/**
 * Render encyclopedia markdown to HTML.
 * Model output is untrusted, so text is escaped before tags are added and
 * the result is passed through DOMPurify.
 */
function formatArticle(content, asFragment) {

    let html = escapeHtml(content);

    // Drop duplicate bibliography sections, not prose or longer heading titles.
    html = html.replace(
        /^## (?:References|See Also|Sources|Citations)[^\S\r\n]*(?:\r?\n|$)[\s\S]*?(?=^## |(?![\s\S]))/gim,
        ''
    );

    const used = new Set();
    const nextSuffix = new Map();
    html = html.replace(/^(#{2,3}) (.+)$/gm, (_match, marks, title) => {
        const base = headingId(title);
        let id = base;
        let suffix = nextSuffix.get(base) || 2;
        while (used.has(id)) id = base + '-' + suffix++;
        nextSuffix.set(base, suffix);
        used.add(id);
        const tag = 'h' + marks.length;
        return `<${tag} id="${id}" class="grok-${tag}">${title}</${tag}>`;
    });

    html = html.replace(/\*\*(.+?)\*\*/g, '<strong class="grok-bold">$1</strong>');
    // The opening * must touch the text and the span stays on one line, or two
    // "* item" bullets pair up as italics before the list rule runs.
    html = html.replace(/\*([^*\s][^*\n]*)\*/g, '<em class="grok-italic">$1</em>');
    html = html.replace(/\[(\d+)\]/g, '<sup class="grok-citation" title="Source $1">[$1]</sup>');
    html = html.replace(/^[•\-*]\s+(.+)$/gm, '<li class="grok-li">$1</li>');
    html = html.replace(/((?:<li class="grok-li">.*?<\/li>\s*)+)/g, '<ul class="grok-ul">$1</ul>');
    html = html.replace(/^&gt; (.+)$/gm, '<blockquote class="grok-quote">$1</blockquote>');

    html = html
        .split('\n\n')
        .map(para => {
            const trimmed = para.trim();
            if (!trimmed) return '';
            if (
                trimmed.startsWith('<h') ||
                trimmed.startsWith('<ul') ||
                trimmed.startsWith('<blockquote')
            ) {
                return trimmed;
            }
            return `<p class="grok-p">${trimmed}</p>`;
        })
        .join('\n');

    return DOMPurify.sanitize(html, {
        USE_PROFILES: { html: true },
        RETURN_DOM_FRAGMENT: asFragment,
    });
}

export function renderGrokipediaMarkdown(content) {
    return content ? formatArticle(content, false) : '';
}

// Use the same filtered headings and unique anchors as the displayed article.
export function articleContents(markdown) {
    if (!markdown) return [];
    const fragment = formatArticle(markdown, true);
    const items = [];
    let parent;
    for (const heading of fragment.querySelectorAll('h2, h3')) {
        const title = heading.textContent.trim();
        const id = heading.id;
        if (heading.tagName === 'H2') {
            parent = null;
            if (/^(related topics|further reading)$/i.test(title)) continue;
            parent = { id, title, level: 2, subItems: [] };
            items.push(parent);
        } else if (parent) {
            parent.subItems.push({ id, title, level: 3 });
        }
    }
    return items;
}
