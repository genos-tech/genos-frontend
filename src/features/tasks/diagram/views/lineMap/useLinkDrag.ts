// Dragging from a dot's handle onto the task that waits on it (MIP-3148). Only the drop saves:
// nothing is sent while the line is drawn, and Escape or a drop on empty space ends it.
import { useCallback, useEffect, useRef, useState } from "react";

import { textScale } from "../../../../../theme/tokens";

/** A press that travels this far is a drag. */
const DRAG_PX = 4;
/** Near an edge of the scrolled map, it scrolls on by this much. */
const EDGE_PX = 40;
const EDGE_STEP_PX = 12;
const EDGE_EVERY_MS = 50;

export type LinkDrag = {
    /** The task that must finish first. */
    from: number;
    /** The pointer, in the map's own coordinates. */
    x: number;
    y: number;
    /** The task under it, which would wait. */
    to: number | null;
};

type Press = {
    /** What the pointer is measured against; it may scroll while dragging. */
    surface: Element;
    /** The task at a point of the map, or null on empty space. */
    taskAt: (x: number, y: number) => number | null;
    onDrop: (from: number, to: number) => void;
    /** A drag ended, by a drop or a cancel. Not called for a press that never moved. */
    onEnd: () => void;
};

export const useLinkDrag = () => {
    const [drag, setDrag] = useState<LinkDrag | null>(null);
    /** The task whose handle is down, from the press to the release. */
    const [held, setHeld] = useState<number | null>(null);
    const release = useRef<() => void>(() => {});

    const cancel = useCallback(() => {
        release.current();
        setDrag(null);
    }, []);

    const press = useCallback(
        (e: React.PointerEvent, from: number, { surface, taskAt, onDrop, onEnd }: Press) => {
            // The handle in hand can be pressed again (a second finger): that ends the first drag.
            cancel();
            // Ctrl with a click opens the menu on a Mac, and the menu may keep the release.
            if (e.button !== 0 || e.ctrlKey) return;
            const touch = e.pointerType === "touch";
            // No text is selected under the drag.
            e.preventDefault();
            const x0 = e.clientX;
            const y0 = e.clientY;
            let lastX = x0;
            let lastY = y0;
            let started = false;
            let edge: number | undefined;
            const at = (): LinkDrag => {
                const box = surface.getBoundingClientRect();
                // In the map's layout units: it is drawn `textScale()` times as large.
                const x = (lastX - box.left) / textScale();
                const y = (lastY - box.top) / textScale();
                const to = taskAt(x, y);
                return { from, x, y, to: to === from ? null : to };
            };
            const follow = () => {
                if (!surface.isConnected) return cancel();
                setDrag(at());
            };
            const scroller = surface.closest<HTMLElement>("[data-linemap-scroll]");
            const toEdge = (pos: number, low: number, high: number) =>
                pos > high - EDGE_PX ? EDGE_STEP_PX : pos < low + EDGE_PX ? -EDGE_STEP_PX : 0;
            const start = () => {
                started = true;
                // The pointer stays still while the wheel moves the map under it.
                window.addEventListener("scroll", follow, true);
                edge = window.setInterval(() => {
                    const box = scroller?.getBoundingClientRect();
                    if (!scroller || !box || box.width === 0) return;
                    const dx = toEdge(lastX, box.left, box.right);
                    const dy = toEdge(lastY, box.top, box.bottom);
                    if (!dx && !dy) return;
                    scroller.scrollLeft += dx;
                    scroller.scrollTop += dy;
                    follow();
                }, EDGE_EVERY_MS);
            };
            const onMove = (ev: PointerEvent) => {
                lastX = ev.clientX;
                lastY = ev.clientY;
                if (!started) {
                    if (Math.hypot(lastX - x0, lastY - y0) <= DRAG_PX) return;
                    start();
                }
                follow();
            };
            const onUp = (ev: PointerEvent) => {
                // Where it was let go, over the map as it is laid out now.
                lastX = ev.clientX;
                lastY = ev.clientY;
                done();
                setDrag(null);
                if (!started || !surface.isConnected) return;
                const { to } = at();
                if (to != null) onDrop(from, to);
            };
            const onKey = (ev: KeyboardEvent) => {
                if (ev.key !== "Escape" || !started) return;
                // The dialog around the map stays open.
                ev.preventDefault();
                ev.stopPropagation();
                cancel();
            };
            // A finger held still would open a menu; a mouse that opens one has let go.
            const onMenu = (ev: Event) => {
                if (touch) ev.preventDefault();
                else cancel();
            };
            const done = () => {
                window.clearInterval(edge);
                window.removeEventListener("scroll", follow, true);
                window.removeEventListener("contextmenu", onMenu, true);
                window.removeEventListener("pointermove", onMove, true);
                window.removeEventListener("pointerup", onUp, true);
                window.removeEventListener("pointercancel", cancel, true);
                window.removeEventListener("blur", cancel);
                window.removeEventListener("keydown", onKey, true);
                release.current = () => {};
                setHeld(null);
                if (started) onEnd();
            };
            // Captured, as in useDotMove: the dialog keeps its pointer events from the window.
            window.addEventListener("pointermove", onMove, true);
            window.addEventListener("pointerup", onUp, true);
            window.addEventListener("pointercancel", cancel, true);
            window.addEventListener("blur", cancel);
            window.addEventListener("keydown", onKey, true);
            window.addEventListener("contextmenu", onMenu, true);
            release.current = done;
            setHeld(from);
        },
        [cancel]
    );

    useEffect(() => () => release.current(), []);

    return { drag, held, press, cancel };
};
