import { useCallback, useEffect, useRef, useState } from "react";

import { onNextInput, onUrlLinkModalClosed } from "../../../../../hooks/common/urlLinkModalEvents";

/** The same wait as a `#` task mention before its card opens under a mouse. */
const HOVER_DELAY_MS = 250;
/** Long enough to move the mouse from a dot onto its card. */
const LEAVE_DELAY_MS = 150;

/** Which stop or row shows its card (MIP-3146). One for the whole map. */
export const useStopCard = () => {
    const [cardId, setCardId] = useState<number | null>(null);
    const timer = useRef<number | undefined>(undefined);
    const show = useCallback((id: number, delay = 0) => {
        window.clearTimeout(timer.current);
        if (delay > 0) timer.current = window.setTimeout(() => setCardId(id), delay);
        else setCardId(id);
    }, []);
    const hide = useCallback(() => {
        window.clearTimeout(timer.current);
        setCardId(null);
    }, []);
    /**
     * `id`'s stop lost the focus: its own card closes. Not another's, which a finger held on a
     * second dot has just opened before the focus left the first.
     */
    const blurred = useCallback((id: number) => {
        setCardId((now) => (now === id ? null : now));
    }, []);
    const hover = useCallback((id: number) => show(id, HOVER_DELAY_MS), [show]);
    /** The mouse left the stop or the card: closes soon, unless it arrives on the card. */
    const leave = useCallback(() => {
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setCardId(null), LEAVE_DELAY_MS);
    }, []);
    const keep = useCallback(() => window.clearTimeout(timer.current), []);
    // Focus comes back to a stop when the task's modal closes (MIP-3180): that focus is not a
    // new visit, so no card pops over the map for it. Until another stop is focused or a key is
    // pressed on this one.
    const left = useRef<number | null>(null);
    const leaveFor = useCallback(
        (id: number) => {
            hide();
            left.current = id;
        },
        [hide]
    );
    const cameBack = useCallback((id: number) => {
        if (left.current !== id) left.current = null;
        return left.current != null;
    }, []);
    const moveOn = useCallback(() => void (left.current = null), []);
    // After the modal has closed and the focus is back, the next press or key is a new visit.
    useEffect(() => {
        let stop = () => {};
        const unsubscribe = onUrlLinkModalClosed(() => {
            stop();
            stop = onNextInput(moveOn);
        });
        return () => {
            unsubscribe();
            stop();
        };
    }, [moveOn]);
    useEffect(() => () => window.clearTimeout(timer.current), []);

    // A tap elsewhere closes it, also where a tap moves no focus.
    useEffect(() => {
        if (cardId == null) return;
        const away = (event: Event) => {
            // The link handle too: closed here, it would be gone before it hears its own press
            // (MIP-3173).
            const own = `[data-stop="${cardId}"], [data-row="${cardId}"], [data-link-handle="${cardId}"], [role="tooltip"]`;
            if (!(event.target as Element).closest?.(own)) hide();
        };
        // Captured: a dialog keeps presses inside it from reaching `document`.
        document.addEventListener("pointerdown", away, true);
        return () => document.removeEventListener("pointerdown", away, true);
    }, [cardId, hide]);

    return { cardId, show, hover, leave, keep, hide, leaveFor, cameBack, moveOn, blurred };
};
