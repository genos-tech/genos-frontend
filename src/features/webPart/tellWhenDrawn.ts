import { startOver } from "./waitingState";
import { tellApp } from "./webPart";

/**
 * What says that a phone app screen shows what it was opened for. `ready` only lifts the app's
 * cover; the rows or the text can come later. The app times this for the phone's console.
 */
const CONTENT = [
    'iframe[referrerpolicy="no-referrer"]', // an HTML note
    '[data-testid="task-card"]', // a board or a project
    '[data-testid="today-summary"]', // the dashboard's Today tab
    '[data-testid="task-list-item"]', // its other tabs
    '[role="dialog"] [role="tabpanel"]', // settings
    "[data-note-refused]", // a note that is gone, or not this person's to read
    "[data-note-body-loaded]", // a note with no text that this person may only read
].join(", ");

/** The page says that it could not fetch what it was opened for. */
const FAILED = "[data-load-failed]";

export type Drawn = "drawn" | "failed";

/**
 * The editor is there, with one empty line, before the text of a note or a description is. It can
 * be typed in only once the text has loaded, so an empty one that can is what there is.
 */
const written = (editor: Element): boolean =>
    editor.getAttribute("contenteditable") === "true" ||
    !!editor.textContent?.trim() ||
    !!editor.querySelector("img, video, table");

const found = (): Drawn | null => {
    if (document.querySelector(FAILED)) return "failed";
    if (document.querySelector(CONTENT)) return "drawn";
    // The stored copy over the page is not the page's own content.
    return [...document.querySelectorAll(".bn-editor")].some(
        (editor) => !editor.closest("[data-stored-note]") && written(editor)
    )
        ? "drawn"
        : null;
};

/** Whether the page's own content, or why there is none, is on it now. */
export const isDrawnNow = (): boolean => found() !== null;

/**
 * Calls `then` once, when the content is first there. After `giveUpMs` it stops looking and calls
 * `orElse`. Returns how to stop.
 */
export const whenDrawn = (
    then: (what: Drawn) => void,
    giveUpMs: number,
    orElse?: () => void
): (() => void) => {
    let watch: MutationObserver | undefined;
    let timer: number | undefined;
    const stop = () => {
        watch?.disconnect();
        window.clearTimeout(timer);
    };
    const look = () => {
        const what = found();
        if (!what) return false;
        stop();
        then(what);
        return true;
    };
    if (!look()) {
        watch = new MutationObserver(look);
        watch.observe(document.body, {
            childList: true,
            subtree: true,
            characterData: true,
            attributes: true,
            attributeFilter: [
                "contenteditable",
                "data-note-body-loaded",
                "data-load-failed",
                "data-note-refused",
            ],
        });
        timer = window.setTimeout(() => {
            stop();
            orElse?.();
        }, giveUpMs);
    }
    return stop;
};

/** An empty screen never shows any: stop looking. */
const GIVE_UP_MS = 60_000;

/** Tells the app once, when the content is first there. Returns how to stop, on leaving. */
export const tellWhenDrawn = (): (() => void) => {
    const stop = whenDrawn(
        (what) => tellApp({ type: what === "failed" ? "load-failed" : "drawn" }),
        GIVE_UP_MS
    );
    return () => {
        stop();
        startOver();
    };
};
