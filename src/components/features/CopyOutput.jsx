import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { copyToClipboard } from '@/lib/utils';

export default function CopyOutput({ text, className }) {
    const [result, setResult] = useState(null);

    useEffect(() => {
        if (result?.status !== 'copied') return;
        const timer = setTimeout(() => {
            // A queued callback can still run after the next copy has started.
            setResult(current => (current === result ? null : current));
        }, 1500);
        return () => clearTimeout(timer);
    }, [result]);

    const pending = result?.status === 'pending';
    const handleCopy = async () => {
        if (pending) return;
        setResult({ status: 'pending' });
        const success = await copyToClipboard(text);
        setResult(success ? { status: 'copied', text } : { status: 'failed' });
    };

    const copied = result?.status === 'copied' && result.text === text;
    const Icon = copied ? Check : Copy;
    return (
        <div className="flex flex-wrap items-center gap-2">
            <button
                type="button"
                className={className}
                aria-disabled={pending}
                onClick={handleCopy}
            >
                <Icon aria-hidden="true" className="h-3 w-3" />
                {copied ? 'Copied' : 'Copy'}
            </button>
            <span role="status" className="text-xs">
                {result?.status === 'failed' && 'Copy failed. Select the text to copy it manually.'}
                {copied && <span className="sr-only">Copied to clipboard</span>}
            </span>
        </div>
    );
}
