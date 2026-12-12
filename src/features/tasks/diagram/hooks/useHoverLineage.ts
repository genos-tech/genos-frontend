import { useCallback, useEffect, useRef, useState } from "react";

/** How long the highlight waits for the next card after the pointer leaves one. */
export const HOVER_GRACE_MS = 300;
/** How long the veil takes to come and go. */
export const VEIL_FADE_MS = 150;

type HoverLineage = {
    /** The card whose lineage is lit. Kept while the veil fades out, so its cards do not
     *  sink under the veil on the way. */
    litId: number | null;
    /** Whether the rest of the graph is dimmed (false while the veil fades out). */
    dimmed: boolean;
    enter: (id: number) => void;
    leave: () => void;
    /** Drop the highlight at once: the graph left the screen. */
    clear: () => void;
};

/**
 * Which card's lineage the graph shows (MIP-3177). Moving from card to card crosses a gap
 * each time; dropping the highlight there flashed the whole graph at every card. So a leave
 * waits: the next card takes the highlight over and the dimming stays put.
 */
export const useHoverLineage = (): HoverLineage => {
    const [litId, setLitId] = useState<number | null>(null);
    const [dimmed, setDimmed] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    const enter = useCallback((id: number) => {
        clearTimeout(timer.current);
        setLitId(id);
        setDimmed(true);
    }, []);
    const leave = useCallback(() => {
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
            setDimmed(false);
            timer.current = setTimeout(() => setLitId(null), VEIL_FADE_MS);
        }, HOVER_GRACE_MS);
    }, []);
    const clear = useCallback(() => {
        clearTimeout(timer.current);
        setLitId(null);
        setDimmed(false);
    }, []);
    useEffect(() => () => clearTimeout(timer.current), []);

    return { litId, dimmed, enter, leave, clear };
};
