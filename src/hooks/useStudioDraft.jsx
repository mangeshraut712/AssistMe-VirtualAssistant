import { createContext, useContext, useEffect, useState } from 'react';

const Drafts = createContext(null);

// Keep only source text across panel unmounts. Closing the studio drops the cache.
export function StudioDrafts({ children }) {
    const [drafts] = useState(() => new Map());
    return <Drafts.Provider value={drafts}>{children}</Drafts.Provider>;
}

export function useStudioDraft(tool) {
    const drafts = useContext(Drafts);
    const [text, setText] = useState(() => drafts?.get(tool) ?? '');
    useEffect(() => {
        if (text) drafts?.set(tool, text);
        else drafts?.delete(tool);
    }, [drafts, tool, text]);
    return [text, setText];
}
