import type { FloatingUIOptions } from "@blocknote/react";
import { flip, offset, shift, size } from "@floating-ui/react";

/** The gap the floating comment card keeps from the window's edges. */
const EDGE_GAP = 8;
/** Below this the card is no use; it may then reach past the window. */
const MIN_HEIGHT = 200;

/**
 * Placement of the floating comment card (new comment and open thread). BlockNote's own middleware
 * with an edge gap, plus the room the window has on the chosen side, which App.css reads as
 * `--comment-card-room` so a tall card stays inside the window.
 */
export const COMMENT_CARD_UI_OPTIONS: FloatingUIOptions = {
    useFloatingOptions: {
        middleware: [
            offset(10),
            shift({ padding: EDGE_GAP }),
            flip({ padding: EDGE_GAP }),
            size({
                padding: EDGE_GAP,
                apply({ availableHeight, elements }) {
                    elements.floating.style.setProperty(
                        "--comment-card-room",
                        `${Math.max(MIN_HEIGHT, Math.floor(availableHeight))}px`
                    );
                },
            }),
        ],
    },
};
