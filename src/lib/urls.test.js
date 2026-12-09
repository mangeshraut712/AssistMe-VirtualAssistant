import { describe, expect, it } from 'vitest';
import { isSafeHttpUrl, joinApiUrl } from './urls';

describe('isSafeHttpUrl', () => {
    it('accepts http and https URLs, ignoring surrounding whitespace', () => {
        expect(isSafeHttpUrl('https://example.com/a?b=1')).toBe(true);
        expect(isSafeHttpUrl('  http://example.com ')).toBe(true);
    });

    it('rejects dangerous schemes, relative paths, blanks and non-strings', () => {
        expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
        expect(isSafeHttpUrl('data:text/html,hi')).toBe(false);
        expect(isSafeHttpUrl('/relative/path')).toBe(false);
        expect(isSafeHttpUrl('   ')).toBe(false);
        expect(isSafeHttpUrl(null)).toBe(false);
        expect(isSafeHttpUrl(42)).toBe(false);
    });
});

describe('joinApiUrl', () => {
    it('joins with exactly one slash', () => {
        expect(joinApiUrl('https://api.test', '/chat')).toBe('https://api.test/chat');
        expect(joinApiUrl('https://api.test///', 'chat')).toBe('https://api.test/chat');
    });

    it('handles empty base and path', () => {
        expect(joinApiUrl('', '/chat')).toBe('/chat');
        expect(joinApiUrl(undefined, undefined)).toBe('/');
    });
});
