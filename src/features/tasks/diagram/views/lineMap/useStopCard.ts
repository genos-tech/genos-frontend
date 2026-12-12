import { useCallback, useEffect, useRef, useState } from "react";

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
    const hover = useCallback((id: number) => show(id, HOVER_DELAY_MS), [show]);
    /** The mouse left the stop or the card: closes soon, unless it arrives on the card. */
    const leave = useCallback(() => {
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setCardId(null), LEAVE_DELAY_MS);
    }, []);
    const keep = useCallback(() => window.clearTimeout(timer.current), []);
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

    return { cardId, show, hover, leave, keep, hide };
};
