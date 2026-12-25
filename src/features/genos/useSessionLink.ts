// `/workspace/genos?session=<id>` opens that conversation. The phone app links here for a change
// that waits for a yes: it is looked at and allowed on this page (MIP-3913).
import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";

const PARAM = "session";

export const useSessionLink = (
    /** False until it is known who is signed in and in which team. */
    isReady: boolean,
    openSession: (sessionId: string) => void
) => {
    const [search, setSearch] = useSearchParams();
    const sessionId = search.get(PARAM);
    // The page can be drawn again before the address has changed.
    const followed = useRef<string | null>(null);
    useEffect(() => {
        if (sessionId === null) followed.current = null;
        if (sessionId === followed.current || sessionId === null || !isReady) return;
        followed.current = sessionId;
        // Taken out of the address, so that a reload keeps the conversation which is open then.
        setSearch(
            (now) => {
                const rest = new URLSearchParams(now);
                rest.delete(PARAM);
                return rest;
            },
            { replace: true }
        );
        if (sessionId) openSession(sessionId);
    }, [sessionId, isReady, openSession, setSearch]);
};
