import { useEffect, useId, useRef } from "react";

import { pushModalPage, releaseModalPage, subscribeModalHistory } from "../../utils/modalHistory";

/**
 * Makes browser Back (the phone's gesture) close a dialog instead of leaving the page under it
 * (MIP-3176): one history entry while it is open, taken out again when it closes another way.
 * Layers close one per Back, the last opened first. Forward does not reopen it.
 */
export const useCloseOnBack = (open: boolean, onClose: () => void): void => {
    const owner = useId();
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;
    useEffect(() => {
        if (!open) return;
        const unsubscribe = subscribeModalHistory(owner, (page) => {
            if (page === null) onCloseRef.current();
        });
        pushModalPage(owner, true);
        return () => {
            unsubscribe();
            releaseModalPage(owner);
        };
    }, [open, owner]);
};
