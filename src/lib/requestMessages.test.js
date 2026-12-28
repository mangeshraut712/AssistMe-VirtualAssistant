import { expect, it } from 'vitest';
import { requestMessages } from './requestMessages';

it('counts eligible messages before applying the limit and keeps all 100 at the boundary', () => {
    const messages = Array.from({ length: 100 }, (_, i) => ({ role: 'user', content: String(i) }));
    expect(
        requestMessages([
            ...messages.slice(0, 99),
            { role: 'assistant', content: '   ' },
            { role: 'user', content: 'local only', metadata: { local: true } },
            { role: 'assistant', content: 'offline', metadata: { failed: true } },
            messages[99],
        ])
    ).toEqual(messages);
});

it('skips missing or non-text entries without losing the following turn', () => {
    const turn = { role: 'user', content: 'Continue' };
    expect(
        requestMessages([
            null,
            { role: 'assistant' },
            { role: 'assistant', content: 42 },
            { role: 'assistant', content: ['fragment'] },
            turn,
        ])
    ).toEqual([turn]);
});
