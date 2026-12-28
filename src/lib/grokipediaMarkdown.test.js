import { describe, expect, it } from 'vitest';
import { renderGrokipediaMarkdown, tocHeadingId, articleContents } from './grokipediaMarkdown';
import { isSafeHttpUrl, joinApiUrl } from './urls';

function render(html) {
    const host = document.createElement('div');
    host.innerHTML = html;
    return host;
}

describe('renderGrokipediaMarkdown', () => {
    it('keeps emphasis and does not execute markup from the article', () => {
        const html = renderGrokipediaMarkdown(
            '## Hello <img src=x onerror=alert(1)>\n\n<script>alert(1)</script>\n\n**bold** and *italic*'
        );
        const host = render(html);

        expect(host.querySelector('script')).toBeNull();
        expect(host.querySelector('img')).toBeNull();
        expect(host.querySelector('h2')?.textContent).toContain('Hello');
        expect(host.querySelector('h2')?.getAttribute('onerror')).toBeNull();
        expect(host.querySelector('strong')?.textContent).toBe('bold');
        expect(host.querySelector('em')?.textContent).toBe('italic');
        expect(host.textContent).toContain('alert(1)');
    });

    it('omits only standalone bibliography headings and keeps ordinary article text', () => {
        const host = render(renderGrokipediaMarkdown([
            '## Sources of Light',
            'Keep this discussion of light.',
            'A phrase such as ## References can occur in prose.',
            '### Sources in diagrams',
            'Keep this subsection.',
            '## References',
            'Hide the duplicate bibliography.',
            '### Bibliography details',
            'Also hide its subsection.',
            '## Background',
            'Keep the next article section.',
            '## Citations',
            'Hide citations at the end.',
        ].join('\n\n')));

        expect([...host.querySelectorAll('h2')].map(item => item.textContent))
            .toEqual(['Sources of Light', 'Background']);
        expect(host.querySelector('h3')?.textContent).toBe('Sources in diagrams');
        expect(host.textContent).toContain('## References can occur in prose.');
        expect(host.textContent).toContain('Keep the next article section.');
        expect(host.textContent).not.toContain('Hide');
        expect(host.textContent).not.toContain('Also hide');
    });

    it('does not let a heading break out of its attribute', () => {
        const html = renderGrokipediaMarkdown('## Hello " onclick=alert(1)');
        const host = render(html);
        const heading = host.querySelector('h2');

        expect(heading).toBeTruthy();
        expect(heading.getAttribute('onclick')).toBeNull();
        expect(heading.textContent).toContain('Hello');
    });
    it('renders "* " bullets as list items, not italics', () => {
        const host = render(renderGrokipediaMarkdown('## Facts\n\n* Alpha\n* Beta'));
        const items = [...host.querySelectorAll('li')].map(li => li.textContent.trim());

        expect(items).toEqual(['Alpha', 'Beta']);
        expect(host.querySelector('em')).toBeNull();
    });

    it('still italicises a *word* inside a bullet', () => {
        const host = render(renderGrokipediaMarkdown('* one *two*\n* three'));

        expect(host.querySelectorAll('li')).toHaveLength(2);
        expect(host.querySelector('li em').textContent).toBe('two');
    });
});

describe('isSafeHttpUrl', () => {
    it('allows http(s) and rejects other schemes', () => {
        expect(isSafeHttpUrl('https://example.com/a')).toBe(true);
        expect(isSafeHttpUrl('http://example.com')).toBe(true);
        expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
        expect(isSafeHttpUrl('data:text/html,hi')).toBe(false);
        expect(isSafeHttpUrl('not a url')).toBe(false);
    });
});

describe('joinApiUrl', () => {
    it('joins a configured backend without a double slash', () => {
        expect(joinApiUrl('', '/api/gemini/key')).toBe('/api/gemini/key');
        expect(joinApiUrl('https://api.example.com/', '/api/chat')).toBe(
            'https://api.example.com/api/chat'
        );
        expect(joinApiUrl('https://api.example.com', 'api/chat')).toBe(
            'https://api.example.com/api/chat'
        );
    });
});

describe('tocHeadingId', () => {
    it.each(['Awards & Recognition', "Mars' Moons", 'What is AI?', 'Plain heading'])(
        'matches the id of the rendered heading for "%s"',
        title => {
            const host = render(renderGrokipediaMarkdown(`## ${title}\n\ntext`));

            expect(host.querySelector('h2')?.id).toBe(tocHeadingId(title));
        }
    );
});

it('keeps distinct multilingual and repeated destinations across heading levels', () => {
    const markdown = '## इतिहास\n## भूगोल\n## Natural Resources\n### Water\n## Water\n## Water-2\n## Sources\nref';
    const host = render(renderGrokipediaMarkdown(markdown));
    const items = articleContents(markdown);
    expect(items[2].title).toBe('Natural Resources');
    expect(items[2].subItems[0].title).toBe('Water');
    const ids = [...host.querySelectorAll('h2, h3')].map(node => node.id);
    expect(items.flatMap(item => [item.id, ...item.subItems.map(child => child.id)])).toEqual(ids);
    expect(ids).toHaveLength(6);
    expect(new Set(ids).size).toBe(6);
});
