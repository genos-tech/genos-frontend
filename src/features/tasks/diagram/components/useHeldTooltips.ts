import { PointerEvent, useState } from "react";

/**
 * A graph card mounts its tooltips when the mouse first reaches it, not on the first drawing
 * (MIP-3191: with hundreds of cards they were a third of the drawing). Only where a mouse can
 * hover: on a touch screen the pointer arrives with the press, and mounting the tooltips then
 * would swap the button out from under the tap.
 */
export const useHeldTooltips = (onCanvas: boolean, mayArm: boolean) => {
    const [held, setHeld] = useState(
        () => onCanvas && window.matchMedia?.("(hover: hover)").matches === true
    );
    const onPointerEnter = (e: PointerEvent) => {
        if (mayArm && e.pointerType === "mouse") setHeld(false);
    };
    return { held, onPointerEnter };
};
