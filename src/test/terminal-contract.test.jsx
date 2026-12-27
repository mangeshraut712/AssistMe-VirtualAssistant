import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import App from '../App';

afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
});

function openStream(content, model, metadata) {
    const wire = [
        'event: delta\ndata: ' + JSON.stringify({ content }),
        ...(metadata ? ['data: ' + JSON.stringify({ metadata })] : []),
        'event: done\ndata: ' + JSON.stringify({ response: content, model, tokens: 2 }),
    ].join('\n\n');
    const request = vi.fn(async () => new Response(wire + '\n\n'));
    vi.stubGlobal('fetch', request);
    render(
        <MemoryRouter>
            <App />
        </MemoryRouter>
    );
    return request;
}

function send(text) {
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: text } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
}

const lastReply = () => JSON.parse(localStorage.getItem('conversations'))[0].messages.at(-1);

it.each(['', ' \n\t'])('excludes blank completion %j from the next request', async content => {
    const request = openStream(content, 'demo/model-x');
    send('First');
    await waitFor(() => expect(lastReply().metadata?.failed).toBe(true));
    send('Second');
    expect(JSON.parse(request.mock.calls[1][1].body).messages).toEqual([
        { role: 'user', content: 'First' },
        { role: 'user', content: 'Second' },
    ]);
    await waitFor(() => expect(lastReply().metadata?.failed).toBe(true));
});

it.each([
    ['demo/model-x', undefined],
    ['demo/model-x', { usage: { total_tokens: 17 } }],
    [undefined, { model: 'demo/model-x', usage: { total_tokens: 17 } }],
])(
    'persists the model without repeating deltas or replacing usage (%j, %j)',
    async (model, metadata) => {
        openStream('  Test response\n', model, metadata);
        send('First');
        await waitFor(() => expect(lastReply().metadata?.model).toBe('demo/model-x'));
        expect(lastReply().content).toBe('  Test response\n');
        expect(lastReply().metadata.usage).toEqual(metadata?.usage);
        expect(screen.getByRole('log').textContent).toContain('model-x');
    }
);

it('recovers a saved chat with an older blank reply without trimming valid text', async () => {
    const first = { role: 'user', content: '  Keep my spacing\n' };
    localStorage.setItem(
        'conversations',
        JSON.stringify([
            { id: 1, title: 'Saved', messages: [first, { role: 'assistant', content: '  \t' }] },
        ])
    );
    const request = openStream('Recovered', 'demo/model-x');
    send('Second');
    expect(JSON.parse(request.mock.calls[0][1].body).messages).toEqual([
        first,
        { role: 'user', content: 'Second' },
    ]);
    await waitFor(() => expect(lastReply().content).toBe('Recovered'));
});

it('discards malformed stored messages before sending a recovered conversation', async () => {
    const first = { role: 'user', content: 'First' };
    const messages = [first, { role: 'assistant' }, { role: 'assistant', content: 42 }];
    localStorage.setItem('conversations', JSON.stringify([{ id: 1, title: 'Saved', messages }]));
    const request = openStream('Recovered', 'demo/model-x');
    send('Second');
    expect(JSON.parse(request.mock.calls[0][1].body).messages).toEqual([
        first,
        { role: 'user', content: 'Second' },
    ]);
    await waitFor(() => expect(lastReply().content).toBe('Recovered'));
});

it('keeps full local history but sends only complete recent turns after turn 50', async () => {
    const messages = Array.from({ length: 50 }, (_, index) => [
        { role: 'user', content: 'Question ' + index },
        { role: 'assistant', content: 'Answer ' + index },
    ]).flat();
    localStorage.setItem('conversations', JSON.stringify([{ id: 1, title: 'Long', messages }]));
    const request = openStream('Latest', 'demo/model-x');
    send('Next');
    const sent = JSON.parse(request.mock.calls[0][1].body).messages;
    expect(sent.length).toBeLessThanOrEqual(100);
    expect(sent).toEqual([...messages.slice(2), { role: 'user', content: 'Next' }]);
    await waitFor(() => expect(lastReply().content).toBe('Latest'));
    const saved = JSON.parse(localStorage.getItem('conversations'))[0].messages;
    expect(saved.slice(0, 100)).toEqual(messages);
    expect(saved).toHaveLength(102);
});
