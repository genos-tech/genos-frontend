import { PointerEvent, useState } from "react";

const matches = (query: string) => window.matchMedia?.(query).matches === true;

/**
 * A graph card mounts its tooltips when a pointer first hovers it, not on the first drawing
 * (MIP-3191: with hundreds of cards they were a third of the drawing). Only where a mouse is
 * the one way in: a finger arrives with the press, and mounting the tooltips then would swap
 * the button out from under the tap, so a device with a touch screen has them from the start.
 */
export const useHeldTooltips = (onCanvas: boolean, mayArm: boolean) => {
    const [held, setHeld] = useState(
        () => onCanvas && matches("(hover: hover)") && !matches("(any-pointer: coarse)")
    );
    // `pointerover`, not `pointerenter`: an entry that arrived while arming was not allowed
    // (mid-rename) is made up by the next move inside the card. Never with a button down.
    const onPointerOver = (e: PointerEvent) => {
        if (held && mayArm && e.pointerType !== "touch" && !e.buttons) setHeld(false);
    };
    return { held, onPointerOver };
};
