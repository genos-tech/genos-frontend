import { useCallback, useEffect, useRef, useState } from "react";

/** The same wait as a `#` task mention before its card opens under a mouse. */
const HOVER_DELAY_MS = 250;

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
    useEffect(() => () => window.clearTimeout(timer.current), []);

    // A tap elsewhere closes it, also where a tap moves no focus.
    useEffect(() => {
        if (cardId == null) return;
        const away = (event: Event) => {
            const own = `[data-stop="${cardId}"], [data-row="${cardId}"], [role="tooltip"]`;
            if (!(event.target as Element).closest?.(own)) hide();
        };
        document.addEventListener("pointerdown", away);
        return () => document.removeEventListener("pointerdown", away);
    }, [cardId, hide]);

    return { cardId, show, hover, hide };
};
