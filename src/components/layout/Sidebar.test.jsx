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
    it('opens a chat from the keyboard', () => {
        const onSelectChat = vi.fn();
        renderSidebar({ onSelectChat });

        const row = screen.getByRole('button', { name: 'Open Groceries' });
        fireEvent.keyDown(row, { key: 'Enter' });
        fireEvent.keyDown(row, { key: ' ' });

        expect(onSelectChat).toHaveBeenCalledTimes(2);
        expect(onSelectChat).toHaveBeenCalledWith(1);
    });

    it('does not open the chat when a key is pressed on its action buttons', () => {
        const onSelectChat = vi.fn();
        renderSidebar({ onSelectChat });

        fireEvent.keyDown(screen.getByRole('button', { name: 'Delete chat' }), { key: 'Enter' });

        expect(onSelectChat).not.toHaveBeenCalled();
    });

    it('names the rename and delete buttons', () => {
        const onDeleteChat = vi.fn();
        renderSidebar({ onDeleteChat });

        fireEvent.click(screen.getByRole('button', { name: 'Delete chat' }));
        expect(onDeleteChat).toHaveBeenCalledWith(1);

        fireEvent.click(screen.getByRole('button', { name: 'Rename chat' }));
        expect(screen.getByRole('button', { name: 'Save chat name' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Cancel renaming' })).toBeTruthy();
    });
});
