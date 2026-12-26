/**
 * The phone app keeps copies of notes. Once the person writes in a note's page, a copy from before
 * is old: the app is told, so that it does not show it again (MIP-4016).
 */
import { keptVisit, tellApp } from "./webPart";

/** The editor handles some of these itself, and then there is no `input`. */
const WRITES = ["input", "change", "paste", "cut", "drop", "keydown"];

let stop = () => {};

export const stopTellingEdits = (): void => {
    stop();
    stop = () => {};
};

/** Tells the app once, at the first of them on this page. */
export const tellWhenEdited = (): void => {
    stopTellingEdits();
    if (keptVisit() === null) return;
    const wrote = () => {
        stopTellingEdits();
        tellApp({ type: "edited" });
    };
    WRITES.forEach((type) => document.addEventListener(type, wrote, true));
    stop = () => WRITES.forEach((type) => document.removeEventListener(type, wrote, true));
};
