import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import Sidebar from './Sidebar';

const renderSidebar = (props = {}) =>
    render(
        <Sidebar
            show
            onClose={vi.fn()}
            onNewChat={vi.fn()}
            onNavigate={vi.fn()}
            conversations={[{ id: 1, title: 'Groceries', messageCount: 3 }]}
            currentChatId={1}
            onSelectChat={vi.fn()}
            onRenameChat={vi.fn()}
            onDeleteChat={vi.fn()}
            activePath="/"
            {...props}
        />
    );

describe('Sidebar chat rows', () => {
    it('opens a chat from its own button', () => {
        const onSelectChat = vi.fn();
        renderSidebar({ onSelectChat });

        fireEvent.click(screen.getByRole('button', { name: 'Open Groceries' }));

        expect(onSelectChat).toHaveBeenCalledWith(1);
    });

    it('does not nest the rename and delete buttons inside another button', () => {
        renderSidebar();

        const open = screen.getByRole('button', { name: 'Open Groceries' });
        expect(open.querySelector('button')).toBeNull();
        expect(open.contains(screen.getByRole('button', { name: 'Delete chat' }))).toBe(false);
        expect(open.contains(screen.getByRole('button', { name: 'Rename chat' }))).toBe(false);
    });

    it('does not open the chat when its action buttons are used', () => {
        const onSelectChat = vi.fn();
        const onDeleteChat = vi.fn();
        renderSidebar({ onSelectChat, onDeleteChat });

        fireEvent.click(screen.getByRole('button', { name: 'Delete chat' }));

        expect(onDeleteChat).toHaveBeenCalledWith(1);
        expect(onSelectChat).not.toHaveBeenCalled();
    });

    it('names the rename and delete buttons', () => {
        renderSidebar();

        fireEvent.click(screen.getByRole('button', { name: 'Rename chat' }));
        expect(screen.getByRole('button', { name: 'Save chat name' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Cancel renaming' })).toBeTruthy();
    });

    it('exposes visible keyboard focus on the open, rename, and delete controls', () => {
        renderSidebar();

        for (const name of ['Open Groceries', 'Rename chat', 'Delete chat']) {
            const control = screen.getByRole('button', { name });
            control.focus();
            expect(document.activeElement).toBe(control);
            expect(control.className).toContain('focus-visible:ring-2');
        }
    });
});

describe('Sidebar chat rename focus', () => {
    it('returns focus to search when saving removes the row from the filtered list', () => {
        function StatefulSidebar() {
            const [conversations, setConversations] = useState([
                { id: 1, title: 'Groceries', messageCount: 3 },
            ]);
            return (
                <Sidebar
                    show
                    conversations={conversations}
                    onRenameChat={(id, title) =>
                        setConversations(previous =>
                            previous.map(chat => (chat.id === id ? { ...chat, title } : chat))
                        )
                    }
                />
            );
        }

        render(<StatefulSidebar />);
        const search = screen.getByRole('searchbox', { name: 'Search chats' });
        fireEvent.change(search, { target: { value: 'groceries' } });
        fireEvent.click(screen.getByRole('button', { name: 'Rename chat' }));
        const title = document.getElementById('chat-rename-1');
        expect(document.activeElement).toBe(title);
        fireEvent.change(title, { target: { value: 'Pantry' } });
        fireEvent.keyDown(title, { key: 'Enter' });

        expect(screen.queryByRole('button', { name: 'Rename chat' })).toBeNull();
        expect(document.activeElement).toBe(search);
        fireEvent.change(search, { target: { value: '' } });
        expect(screen.getByRole('button', { name: 'Open Pantry' })).toBeTruthy();
    });

    it.each(['Enter', 'Escape'])('keeps renaming during IME %s', key => {
        const onRenameChat = vi.fn();
        renderSidebar({ onRenameChat });
        fireEvent.click(screen.getByRole('button', { name: 'Rename chat' }));
        const input = document.getElementById('chat-rename-1');
        fireEvent.change(input, { target: { value: 'とうきょう' } });

        fireEvent.compositionStart(input);
        expect(fireEvent.keyDown(input, { key, isComposing: true })).toBe(true);
        fireEvent.keyDown(input, { key, isComposing: false, keyCode: 229 });
        expect(onRenameChat).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(input);
        expect(input.value).toBe('とうきょう');
    });

    it('ignores a Safari confirmation with an inconsistent timestamp', () => {
        const onRenameChat = vi.fn();
        renderSidebar({ onRenameChat });
        fireEvent.click(screen.getByRole('button', { name: 'Rename chat' }));
        const input = document.getElementById('chat-rename-1');
        fireEvent.change(input, { target: { value: '東京' } });
        fireEvent.compositionEnd(input);
        const event = new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, bubbles: true });
        Object.defineProperty(event, 'timeStamp', { value: 9999999999999 });
        fireEvent(input, event);
        expect(onRenameChat).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(input);
    });

    it.each(['fresh field', 'after key release', 'after blur', 'after candidate tap'])('accepts Android Enter with code 229 (%s)', async phase => {
        const onRenameChat = vi.fn();
        renderSidebar({ onRenameChat });
        fireEvent.click(screen.getByRole('button', { name: 'Rename chat' }));
        const input = document.getElementById('chat-rename-1');
        fireEvent.change(input, { target: { value: '東京' } });
        if (phase !== 'fresh field') fireEvent.compositionEnd(input);
        if (phase === 'after candidate tap') await new Promise(resolve => setTimeout(resolve, 0));
        if (phase === 'after key release') fireEvent.keyUp(input, { key: 'Enter' });
        if (phase === 'after blur') {
            fireEvent.blur(input);
            fireEvent.focus(input);
        }
        fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 });
        expect(onRenameChat).toHaveBeenCalledTimes(1);
    });

    it('ignores held Enter across both Rename focus transitions', () => {
        const onRenameChat = vi.fn();
        renderSidebar({ onRenameChat });
        const rename = () => screen.getByRole('button', { name: 'Rename chat' });
        const repeat = { key: 'Enter', repeat: true };
        fireEvent.click(rename());
        const input = document.getElementById('chat-rename-1');
        fireEvent.change(input, { target: { value: 'Changed' } });
        expect(fireEvent.keyDown(input, repeat)).toBe(false);
        expect(onRenameChat).not.toHaveBeenCalled();
        fireEvent.keyUp(input, { key: 'Enter' });
        fireEvent.keyDown(input, { key: 'Enter' });
        expect(onRenameChat).toHaveBeenCalledTimes(1);
        expect(fireEvent.keyDown(rename(), repeat)).toBe(false);
        fireEvent.keyUp(rename(), { key: 'Enter' });
        expect(fireEvent.keyDown(rename(), { key: 'Enter' })).toBe(true);
    });

    it.each([
        ['Escape', false],
        ['Enter', true],
    ])('returns focus to Rename after %s in the title field', (key, shouldSave) => {
        const onRenameChat = vi.fn();
        renderSidebar({ onRenameChat });

        const rename = screen.getByRole('button', { name: 'Rename chat' });
        rename.focus();
        expect(document.activeElement).toBe(rename);
        fireEvent.click(rename);

        const input = document.getElementById('chat-rename-1');
        expect(document.activeElement).toBe(input);
        fireEvent.change(input, { target: { value: 'Updated' } });
        const allowDefault = fireEvent.keyDown(input, { key });
        if (shouldSave) expect(allowDefault).toBe(false);

        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Rename chat' }));
        if (shouldSave) expect(onRenameChat).toHaveBeenCalledWith(1, 'Updated');
        else expect(onRenameChat).not.toHaveBeenCalled();
    });
});
