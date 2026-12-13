import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ImperativePanelHandle } from "react-resizable-panels";

/** The narrowest the Tasks sidebar gets: a project row still shows the first word of its name. */
export const SIDEBAR_MIN_PX = 230;
// The share the sidebar always allowed, and the most its floor may take of a narrow window
// (the panel's own maximum is 30).
const MIN_PERCENT = 10;
const MAX_MIN_PERCENT = 25;

/** The panels take percentages only, so the pixel floor is turned into one for this width. */
export const sidebarMinPercent = (groupWidth: number): number =>
    groupWidth > 0
        ? Math.min(
              MAX_MIN_PERCENT,
              Math.max(MIN_PERCENT, Math.ceil((SIDEBAR_MIN_PX / groupWidth) * 1000) / 10)
          )
        : MIN_PERCENT;

/** The sidebar panel's `minSize`, following the width of the panel group `groupId`. */
export const useSidebarMinPercent = (groupId: string): number => {
    const [percent, setPercent] = useState(MIN_PERCENT);
    useLayoutEffect(() => {
        const group = document.querySelector<HTMLElement>(`[data-panel-group-id="${groupId}"]`);
        if (!group) return;
        const measure = () => {
            // A hidden keep-alive Home measures 0: keep what it had.
            if (group.offsetWidth > 0) setPercent(sidebarMinPercent(group.offsetWidth));
        };
        measure();
        if (typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(measure);
        observer.observe(group);
        return () => observer.disconnect();
    }, [groupId]);
    return percent;
};

/**
 * For the sidebar `Panel`. Sizes are percentages, so a floor raised by a narrow window would stay
 * that share when the window widens: a sidebar still sitting at the floor follows it back down.
 */
export const useFollowFloor = (minPercent: number) => {
    const panel = useRef<ImperativePanelHandle>(null);
    const previous = useRef(minPercent);
    useEffect(() => {
        const size = panel.current?.getSize?.();
        if (size !== undefined && minPercent < previous.current) {
            if (Math.abs(size - previous.current) < 0.2) panel.current?.resize(minPercent);
        }
        previous.current = minPercent;
    }, [minPercent]);
    return panel;
};
