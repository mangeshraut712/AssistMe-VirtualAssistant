import { useEffect, useRef, useState } from 'react';

// Abort the transport and ignore callbacks already queued for an older draft.
export function useDraftRequest() {
    const active = useRef(null);
    const [isProcessing, setProcessing] = useState(false);

    useEffect(() => () => active.current?.abort(), []);

    function start() {
        active.current?.abort();
        active.current = new AbortController();
        setProcessing(true);
        return active.current.signal;
    }

    function finish(signal) {
        if (active.current?.signal !== signal) return;
        active.current = null;
        setProcessing(false);
    }

    function cancel() {
        active.current?.abort();
        active.current = null;
        setProcessing(false);
    }

    return { isProcessing, start, finish, cancel };
}
