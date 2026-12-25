/**
 * Whether a wait in the phone app's web view looks like the app's own. Small, because a browser's
 * start carries it: the look itself (`AppWaiting`) arrives with the web view's entry.
 */
import type { ComponentType } from "react";

import { inAppWebMode } from "./webPart";

/**
 * Put here by `AppWaiting` as it loads, for the waits that are in every page's first chunk. Before
 * that the app's cover is still over the page.
 */
export const appWaiting: { Look?: ComponentType<{ label?: string }> } = {};

/** No wait for this long: the screen's first load is over, with something to show or not. */
export const SETTLED_MS = 1_000;

let waits = 0;
let settled = false;
let settling: number | undefined;

/** Said by each `AppWaiting` as it comes. Returns how it says that it has gone. */
export const waitStarted = (): (() => void) => {
    waits += 1;
    window.clearTimeout(settling);
    return () => {
        waits -= 1;
        if (waits === 0) settling = window.setTimeout(() => (settled = true), SETTLED_MS);
    };
};

/** The screen was left: the next one waits as the app does. */
export const startOver = (): void => {
    window.clearTimeout(settling);
    settled = false;
};

/**
 * Whether a wait should look like the app's own: inside the phone app, and only during the first
 * load of the screen. A later wait, for a part of a screen in use, stays as in a browser.
 */
export const waitsLikeApp = (): boolean => !settled && inAppWebMode();
