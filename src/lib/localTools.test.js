import { describe, expect, it } from 'vitest';
import { parseTool, runLocalTool } from './localTools';

describe('local text tools', () => {
    it('keeps colons inside the input', () => {
        expect(parseTool('Checklist: meet at 9:30').body).toBe('meet at 9:30');
        expect(runLocalTool('CHECKLIST: 1. Book trip\n2. Pack tea, coffee')).toBe(
            '☐ Book trip\n☐ Pack tea, coffee'
        );
        expect(runLocalTool('Checklist: bake, cool; serve')).toBe('☐ bake\n☐ cool\n☐ serve');
    });
    it('returns key sentences in source order', () => {
        expect(
            runLocalTool('summarize: The ocean is vast. This is a test. The ocean has waves.')
        ).toBe('Key sentences\n\n• The ocean is vast.\n• The ocean has waves.');
    });
    it('counts words and unicode characters', () => {
        expect(runLocalTool('Count words: São Paulo 🌅')).toContain('2 words · 11 characters');
    });
    it('preserves large numbers, reports invalid JSON and explains unsupported commands', () => {
        expect(runLocalTool('Format JSON: {"id":9007199254740993}')).toContain('9007199254740993');
        expect(runLocalTool('Format JSON: nope')).toContain('Invalid JSON');
        expect(runLocalTool('hello')).toContain('choose an AI model');
        expect(runLocalTool('Checklist:')).toContain('Add your text');
    });
});

describe('local summary sentence boundaries', () => {
    it.each([
        ['朝です。昼です。夜です。明日です。', '朝です。', '昼です。'],
        ['朝です。 昼です。 夜です。 明日です。', '朝です。', '昼です。'],
        ['आज गर्मी है। आज छुट्टी है। चलो खेलें। पानी पिएँ।', 'आज गर्मी है।', 'आज छुट्टी है।'],
        ['पहला।दूसरा॥तीसरा।चौथा।', 'पहला।', 'दूसरा॥'],
        ['朝。"昼。"夜。', '朝。', '"昼。"'],
        ['"朝。""昼。"夜。', '"朝。"', '"昼。"'],
        ["朝。'昼。'夜。", "朝。", "'昼。'"],
        ['「朝。」"昼。"夜。', '「朝。」', '"昼。"'],
        ['「『本当？！』」次。最後。', '「『本当？！』」', '次。'],
        ['「本当？！」次。最後。', '「本当？！」', '次。'],
        [`朝。"'昼。'"夜。`, '朝。', `"'昼。'"`],
        [`朝。'"昼。"'夜。`, '朝。', `'"昼。"'`],
        ['One\n   \nTwo\n    \nThree', 'One', 'Two'],
        ['Version 1.2.3 works. another test. final.', 'Version 1.2.3 works.', 'another test.'],
    ])('selects complete sentences from %s', (source, first, second) => {
        expect(runLocalTool('Summarize: ' + source)).toBe(
            `Key sentences\n\n• ${first}\n• ${second}`
        );
    });
});
