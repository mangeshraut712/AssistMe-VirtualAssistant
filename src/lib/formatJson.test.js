import { describe, expect, it } from 'vitest';
import { formatJson } from './formatJson';

describe('formatJson', () => {
    it('changes whitespace only, including for unsafe integers and duplicate keys', () => {
        const input = String.raw`{ "id": 9007199254740993, "id": -0, "value": 1.230e+99, "text": "\u0061 , [ ]", "empty": [{}, []] }`;
        const compact = String.raw`{"id":9007199254740993,"id":-0,"value":1.230e+99,"text":"\u0061 , [ ]","empty":[{},[]]}`;

        expect(formatJson(input, false)).toBe(compact);
        expect(formatJson(formatJson(input), false)).toBe(compact);
        expect(formatJson(input)).toContain('\n    {},\n    []\n  ]');
    });

    it('preserves escape sequences and scalar values', () => {
        for (const value of [String.raw`"a\\b\"c"`, 'true', 'null', '1.00']) {
            expect(formatJson(` \n${value} \t`)).toBe(value);
        }
    });

    it.each(['', '{"key":}', '[1,]', '{"x":01}', '{}\u00a0'])('rejects invalid JSON: %s', input => {
        expect(() => formatJson(input)).toThrow(SyntaxError);
    });

    it('bounds the size of pretty-printed deeply nested input', () => {
        const deeplyNested = '['.repeat(1000) + '0' + ']'.repeat(1000);
        expect(() => formatJson(deeplyNested)).toThrow(RangeError);
        expect(formatJson(deeplyNested, false)).toBe(deeplyNested);
    });
});
