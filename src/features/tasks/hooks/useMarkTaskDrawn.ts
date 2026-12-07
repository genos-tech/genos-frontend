import { RefObject, useEffect } from "react";

import { markTaskDrawn } from "../../../services/perf/perfMarks";

/**
 * Tells the timing recorder that the requested task is on screen (MIP-3000):
 * once the pane's working copy is that task, after the frame that shows it.
 * A preview that is mounted but hidden (another page's) says nothing.
 */
export const useMarkTaskDrawn = (
    requestedId: number | string | null | undefined,
    shownId: number | string | null | undefined,
    paneRef: RefObject<HTMLElement | null>
): void => {
    const ready = shownId != null && String(shownId) === String(requestedId);
    useEffect(() => {
        if (!ready) return;
        let timer: number | undefined;
        const frame = window.requestAnimationFrame(() => {
            // A task queued from a frame callback runs after that frame is painted.
            timer = window.setTimeout(() => {
                const pane = paneRef.current;
                if (!pane || pane.checkVisibility?.({ visibilityProperty: true }) === false)
                    return;
                markTaskDrawn(Number(requestedId));
            }, 0);
        });
        return () => {
            window.cancelAnimationFrame(frame);
            window.clearTimeout(timer);
        };
    }, [ready, requestedId, paneRef]);
};
