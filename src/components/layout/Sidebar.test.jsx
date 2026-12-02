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
});
