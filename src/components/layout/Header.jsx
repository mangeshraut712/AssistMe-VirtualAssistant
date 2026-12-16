import { Download, Menu, Moon, Plus, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';

const control =
    'inline-flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground shrink-0';

function downloadChat(chat) {
    const text = chat.messages
        .map(message => `${message.role === 'user' ? 'You' : 'AssistMe'}\n${message.content}`)
        .join('\n\n');
    const url = URL.createObjectURL(
        new Blob([chat.title + '\n\n' + text], { type: 'text/plain;charset=utf-8' })
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `assistme-${chat.id}.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Header({
    onOpenSidebar,
    showSidebar,
    onNewChat,
    chat,
    dark,
    onToggleTheme,
}) {
    return (
        <header className="safe-area-top shrink-0">
            <div className="flex items-center gap-2 px-3 sm:px-6 h-16">
                <button
                    className={cn(control, showSidebar && 'md:hidden')}
                    aria-label="Open menu"
                    onClick={onOpenSidebar}
                >
                    <Menu size={20} />
                </button>
                <span
                    className={cn(
                        'truncate text-sm font-semibold',
                        showSidebar && chat?.title === 'New Chat' && 'md:hidden'
                    )}
                >
                    {chat?.title === 'New Chat' ? 'AssistMe' : chat?.title || 'AssistMe'}
                </span>
                <div className="ml-auto flex items-center gap-1">
                    {chat?.messages.length > 0 && (
                        <button
                            className={control}
                            title="Download chat"
                            aria-label="Download chat"
                            onClick={() => downloadChat(chat)}
                        >
                            <Download size={18} />
                        </button>
                    )}
                    <button
                        className={control}
                        title={dark ? 'Light mode' : 'Dark mode'}
                        aria-label={dark ? 'Light mode' : 'Dark mode'}
                        onClick={onToggleTheme}
                    >
                        {dark ? <Sun size={19} /> : <Moon size={19} />}
                    </button>
                    <button
                        className={cn(control, showSidebar && 'md:hidden')}
                        title="Start new chat"
                        aria-label="Start new chat"
                        onClick={onNewChat}
                    >
                        <Plus size={21} />
                    </button>
                </div>
            </div>
        </header>
    );
}
