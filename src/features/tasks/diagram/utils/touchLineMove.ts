/**
 * Moving a line end with a finger (MIP-3170). React Flow starts that move from a mouse
 * press on the grip at a line's end only (`@xyflow/react` 12 and 13), while the move
 * itself already follows touch events. So a touch on a grip is passed on to it as a
 * mouse press, and the finger does the rest through the same `onReconnect`.
 */

/** How far from a selected line's end a finger still takes it: a 44px target. */
const TOUCH_REACH = 22;

const GRIP = ".react-flow__edgeupdater";

const gripUnderFinger = (canvas: Element, x: number, y: number) => {
    // What lies at the point, not `event.target`: Chrome hands a touch just
    // outside a card to the card.
    const under = canvas.ownerDocument.elementFromPoint(x, y);
    // Only the drawing itself: not the controls, legend or message over it. A card
    // keeps its own touches too: moving it, drawing from its dots.
    if (!under?.closest(".react-flow__pane") || under.closest(".react-flow__node")) return null;
    // The selected line first: its end is taken from further away, and ahead of
    // other lines ending on the same dot. The nearer end wins on a short line.
    let nearest: Element | null = null;
    let reach = TOUCH_REACH;
    for (const grip of canvas.querySelectorAll(`.react-flow__edge.selected ${GRIP}`)) {
        const box = grip.getBoundingClientRect();
        const distance = Math.hypot(x - box.x - box.width / 2, y - box.y - box.height / 2);
        if (distance <= reach) {
            nearest = grip;
            reach = distance;
        }
    }
    return nearest ?? under.closest(GRIP);
};

/** Far from every dot, so a release there joins nothing. */
const NOWHERE = { clientX: -10_000, clientY: -10_000 };

type Point = typeof NOWHERE;

/**
 * Follows the finger of a started move until it lifts. Returns the way to drop it.
 * React Flow takes the moved line off the canvas, and a finger keeps reporting to
 * what it first touched: once that is gone its events no longer reach `document`,
 * where React Flow listens, so they are passed on from here as mouse ones. It
 * does not hear a cancelled touch either.
 */
const follow = (doc: Document, target: Element) => {
    const send = (type: string, { clientX, clientY }: Point) =>
        doc.dispatchEvent(new MouseEvent(type, { button: 0, clientX, clientY }));
    const onMove = (e: Event) => {
        if (!target.isConnected) send("mousemove", (e as TouchEvent).touches[0]);
    };
    const onEnd = (e: Event) => {
        stop();
        if (!target.isConnected) send("mouseup", (e as TouchEvent).changedTouches[0]);
    };
    let over = false;
    const drop = () => {
        if (over) return;
        stop();
        send("mousemove", NOWHERE);
        send("mouseup", NOWHERE);
    };
    const stop = () => {
        over = true;
        target.removeEventListener("touchmove", onMove);
        target.removeEventListener("touchend", onEnd);
        target.removeEventListener("touchcancel", drop);
    };
    target.addEventListener("touchmove", onMove);
    target.addEventListener("touchend", onEnd);
    target.addEventListener("touchcancel", drop);
    return { drop, stop };
};

/** Returns the function that stops listening. */
export const listenForTouchLineMove = (canvas: HTMLElement) => {
    let moving: ReturnType<typeof follow> | null = null;
    const onTouchStart = (event: TouchEvent) => {
        // A second finger would steer the line: the move is dropped instead.
        moving?.drop();
        moving = null;
        if (event.touches.length !== 1) return;
        const { clientX, clientY } = event.touches[0];
        const grip = gripUnderFinger(canvas, clientX, clientY);
        if (!grip) return;
        // Captured above the pane, so the canvas does not pan under the line.
        event.stopPropagation();
        moving = follow(canvas.ownerDocument, event.target as Element);
        grip.dispatchEvent(
            new MouseEvent("mousedown", { bubbles: true, button: 0, clientX, clientY })
        );
    };
    canvas.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });
    return () => {
        moving?.stop();
        canvas.removeEventListener("touchstart", onTouchStart, { capture: true });
    };
};
