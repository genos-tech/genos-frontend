import { setContentShown } from "./appWaiting";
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
].join(", ");

/**
 * The editor is there, with one empty line, before the text of a note or a description is. It can
 * be typed in only once the text has loaded, so an empty one that can is what there is.
 */
const written = (editor: Element): boolean =>
    editor.getAttribute("contenteditable") === "true" ||
    !!editor.textContent?.trim() ||
    !!editor.querySelector("img, video, table");

const isDrawn = (): boolean =>
    !!document.querySelector(CONTENT) ||
    [...document.querySelectorAll(".bn-editor")].some(written);

/**
 * Calls `then` once, when the content is first there. After `giveUpMs` it stops looking and calls
 * `orElse`. Returns how to stop.
 */
export const whenDrawn = (
    then: () => void,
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
        if (!isDrawn()) return false;
        stop();
        then();
        return true;
    };
    if (!look()) {
        watch = new MutationObserver(look);
        watch.observe(document.body, {
            childList: true,
            subtree: true,
            characterData: true,
            attributes: true,
            attributeFilter: ["contenteditable"],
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

/**
 * Tells the app once, when the content is first there; a wait after that no longer looks like the
 * app's (`waitsLikeApp`). Returns how to stop looking, when the screen is left.
 */
export const tellWhenDrawn = (): (() => void) => {
    const stop = whenDrawn(() => {
        setContentShown(true);
        tellApp({ type: "drawn" });
    }, GIVE_UP_MS);
    return () => {
        stop();
        setContentShown(false);
    };
};
