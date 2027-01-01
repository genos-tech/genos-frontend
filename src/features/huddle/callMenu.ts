/** The lists that open from the call window's row of controls. */

/** Over the call window (1290). */
export const CALL_MENU_Z_INDEX = 1300;

/** Long lists scroll, and never reach down over the row of controls. */
export const callMenu = {
    maxHeight: "60vh",
    overflow: "auto",
    overscrollBehavior: "contain",
    maxWidth: 300,
} as const;
