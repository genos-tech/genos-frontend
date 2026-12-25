import { whenDrawn } from "./tellWhenDrawn";
import { tellApp, type WebPartView } from "./webPart";

/**
 * A note, settings or a description needs none of the first refresh, so it is shown without
 * waiting for it (`loadInitialData`).
 */
export const shownAtOnce = (view: WebPartView): boolean =>
    view === "screen" || view === "description";

/** How long the app's cover waits for content at most: a screen may have none to show. */
const COVER_AT_MOST_MS = 1_500;

/**
 * Says `ready`, which lifts the app's cover. A screen that is shown at once has nothing drawn
 * yet, so the cover stays until there is something to see. Returns how to stop waiting.
 */
export const sayReady = (view: WebPartView): (() => void) => {
    const say = () => tellApp({ type: "ready" });
    if (shownAtOnce(view)) return whenDrawn(say, COVER_AT_MOST_MS, say);
    say();
    return () => {};
};
