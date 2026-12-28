import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import App from '../App';
import MessageBubble from '../components/layout/MessageBubble';

afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
});

function mockSpeech() {
    const speech = { speak: vi.fn(), cancel: vi.fn() };
    vi.stubGlobal('speechSynthesis', speech);
    vi.stubGlobal(
        'SpeechSynthesisUtterance',
        class {
            constructor(text) {
                this.text = text;
            }
        }
    );
    return speech;
}

function setup(messages = [{ role: 'assistant', content: 'Test reply' }]) {
    const speech = mockSpeech();
    localStorage.setItem(
        'conversations',
        JSON.stringify([
            { id: 1, title: 'Sample', messages },
            { id: 2, title: 'Other', messages: [] },
        ])
    );
    render(
        <MemoryRouter>
            <App />
        </MemoryRouter>
    );
    const click = name => fireEvent.click(screen.getByRole('button', { name }));
    return { speech, click };
}
it.each([true, false])(
    'cancels exactly once when switching chats (manual stop first: %s)',
    stopFirst => {
        const { speech, click } = setup();
        click('Read Aloud');
        expect(speech.speak.mock.calls[0][0].text).toBe('Test reply');
        if (stopFirst) click('Stop Speaking');
        click('Open Other');
        expect(screen.queryByText('Test reply')).toBeNull();
        click('Open Sample');
        expect(screen.getByRole('button', { name: 'Read Aloud' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Stop Speaking' })).toBeNull();
        expect(speech.cancel).toHaveBeenCalledTimes(1);
    }
);

it.each(['onend', 'onerror'])('leaves speech alone after %s', event => {
    const { speech, click } = setup();
    click('Read Aloud');
    act(() => speech.speak.mock.calls[0][0][event]());
    click('Open Other');
    expect(speech.cancel).not.toHaveBeenCalled();
});

it('moves the stop control to the new reply and ignores a delayed end event', () => {
    const { speech, click } = setup(
        ['First', 'Second'].map(content => ({ role: 'assistant', content }))
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'Read Aloud' })[0]);
    const finish = speech.speak.mock.calls[0][0].onend;
    click('Read Aloud');
    expect(speech.cancel).toHaveBeenCalledTimes(1);
    expect(speech.speak.mock.calls[1][0].text).toBe('Second');
    act(() => finish());
    click('Stop Speaking');
    expect(speech.cancel).toHaveBeenCalledTimes(2);
    click('Open Other');
    expect(speech.cancel).toHaveBeenCalledTimes(2);
});

it('keeps the spoken snapshot active across tokens until the control disappears', () => {
    const speech = mockSpeech();
    const reply = content => (
        <MessageBubble message={{ id: 7, role: 'assistant', content }} renderContent={text => text} />
    );
    const { rerender } = render(reply('One'));
    fireEvent.click(screen.getByRole('button', { name: 'Read Aloud' }));
    rerender(reply('One two'));
    expect(speech.cancel).not.toHaveBeenCalled();
    expect(speech.speak).toHaveBeenCalledTimes(1);
    expect(speech.speak.mock.calls[0][0].text).toBe('One');
    expect(screen.getByRole('button', { name: 'Stop Speaking' })).toBeTruthy();
    rerender(reply(''));
    expect(speech.cancel).toHaveBeenCalledTimes(1);
});

it('stops an idless partial reply when a stream error replaces the spoken text', () => {
    const speech = mockSpeech();
    const reply = content => (
        <MessageBubble message={{ role: 'assistant', content }} renderContent={text => text} />
    );
    const { rerender, unmount } = render(reply('Partial reply'));
    fireEvent.click(screen.getByRole('button', { name: 'Read Aloud' }));
    rerender(reply('Partial reply continues'));
    expect(speech.cancel).not.toHaveBeenCalled();
    rerender(reply('No reply from the chat service.'));
    expect(speech.cancel).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Read Aloud' })).toBeTruthy();
    unmount();
    expect(speech.cancel).toHaveBeenCalledTimes(1);
});
