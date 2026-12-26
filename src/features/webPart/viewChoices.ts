/**
 * What a page shown in the phone app was set to show: the board's filters and the dashboard's open
 * sections (MIP-3856). The app's web view keeps nothing from one opening to the next, so the app
 * keeps these: it puts them on the page before it draws, and hears of each change.
 *
 * Choices only, never what a person wrote. In a browser nothing here does anything.
 */
import { inWebPart, tellApp } from "./webPart";

declare global {
    interface Window {
        /** Put there by the phone app: what was chosen, by storage key. */
        genosViewChoices?: Record<string, unknown>;
    }
}

/** The fixed list. The app has the same one. */
const KEPT = [
    /^taskFilters:(board|table):\d{1,12}$/,
    /^genos\.taskStats\.(moreAnalytics|teamLoad)\.[\w-]{1,64}$/,
];
const LONGEST = 4_000;

const isKept = (key: string): boolean => KEPT.some((one) => one.test(key));

/** Writes the app's choices where the screens read them, before they are drawn. */
export const restoreViewChoices = (): void => {
    for (const [key, value] of Object.entries(window.genosViewChoices ?? {})) {
        if (isKept(key) && typeof value === "string") localStorage.setItem(key, value);
    }
};

/** Tells the app what a key holds now. Call it after writing or removing one. */
export const keepViewChoice = (key: string): void => {
    if (!isKept(key) || !inWebPart()) return;
    const value = localStorage.getItem(key);
    // Too long to keep: the app is told to drop what it has, or an older choice would come back.
    const tooLong = value !== null && value.length > LONGEST;
    tellApp({ type: "view-choice", key, value: tooLong ? null : value });
};
