import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { copyToClipboard } from '@/lib/utils';

export default function CopyOutput({ text, className }) {
    return <CopyButton key={text} text={text} className={className} />;
}

function CopyButton({ text, className }) {
    const [status, setStatus] = useState('idle');

    useEffect(() => {
        if (status !== 'copied') return;
        const timer = setTimeout(() => setStatus('idle'), 1500);
        return () => clearTimeout(timer);
    }, [status]);

    const handleCopy = async () => {
        setStatus('pending');
        const success = await copyToClipboard(text);
        setStatus(success ? 'copied' : 'failed');
    };

    const copied = status === 'copied';
    const Icon = copied ? Check : Copy;
    return (
        <div className="flex flex-wrap items-center gap-2">
            <button
                type="button"
                className={className}
                disabled={status === 'pending'}
                onClick={handleCopy}
            >
                <Icon aria-hidden="true" className="h-3 w-3" />
                {copied ? 'Copied' : 'Copy'}
            </button>
            <span role="status" className="text-xs">
                {status === 'failed' && 'Copy failed. Select the text to copy it manually.'}
                {copied && <span className="sr-only">Copied to clipboard</span>}
            </span>
        </div>
    );
}
