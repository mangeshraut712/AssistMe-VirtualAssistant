import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import App from '../App';

const notes = { id: 1, title: 'Notes', messages: [] };
const other = { id: 2, title: 'Other tab', messages: [] };
const save = rows => localStorage.setItem('conversations', JSON.stringify(rows));
const read = () => JSON.parse(localStorage.getItem('conversations'));
const click = name => fireEvent.click(screen.getByRole('button', { name }));

function start(rows) {
    save(rows);
    render(
        <MemoryRouter>
            <App />
        </MemoryRouter>
    );
}

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
});

it('keeps remote additions, renames and deletions on selection and creation', () => {
    start([notes, { ...notes, id: 3, title: 'Old' }]);
    const latest = [other, { ...notes, title: 'Revised' }];
    save(latest);
    click('Open Old');
    expect(read()).toEqual(latest);
    expect(localStorage.getItem('currentChatId')).toBe('1');
    click('New Chat');
    expect(read()).toEqual([expect.objectContaining({ title: 'New Chat' }), ...latest]);
});

it('only removes the selected conversation when another tab has added a chat', () => {
    start([notes]);
    save([other, notes]);
    vi.stubGlobal('confirm', () => true);
    click('Delete chat');
    expect(read()).toEqual([expect.objectContaining({ title: 'New Chat' }), other]);
});

it('retries unsaved additions alongside another tab’s save after quota recovery', () => {
    start([notes]);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
        throw new DOMException('Full', 'QuotaExceededError');
    });
    click('New Chat');
    expect(read()).toEqual([notes]);
    save([other, notes]);
    click('Open Notes');
    expect(read()).toEqual([expect.objectContaining({ title: 'New Chat' }), other, notes]);
});

it('keeps another tab’s messages when renaming after a blocked read', () => {
    start([notes]);
    const messages = [{ role: 'user', content: 'Updated elsewhere' }];
    save([other, { ...notes, messages }]);
    click('Rename chat');
    fireEvent.change(document.querySelector('[name="chat-title"]'), { target: { value: 'Saved' } });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(Storage.prototype, 'getItem').mockImplementationOnce(() => {
        throw new DOMException('Denied', 'SecurityError');
    });
    click('Save chat name');
    expect(read()).toEqual([other, { ...notes, messages }]);
    click('New Chat');
    expect(read().slice(1)).toEqual([other, { ...notes, title: 'Saved', messages }]);
});

it('does not restore cleared history just by selecting a stale chat', () => {
    start([notes, other]);
    localStorage.removeItem('conversations');
    click('Open Other tab');
    expect(read()).toBeNull();
});
