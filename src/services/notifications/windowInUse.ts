/**
 * "Is the person working in Genos now?" The one answer for the whole page: the notification
 * manager, the presence heartbeat, the reminder handshake with the service worker and the
 * finished-answer notice all ask here, so they cannot disagree (MIP-3654).
 *
 * In use = the window is on screen AND has the focus, and somebody is at the computer. A Genos
 * window that is only visible beside another program is not in use: a message inside it is easily
 * missed, so the person gets a card. The same when they walked away and left it in front.
 */

/** A phone or tablet shows one app at a time, and WebKit there reports focus only after a touch:
 *  on screen is in use, as it always was. */
export const isTouchDevice = (): boolean =>
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches;

/** Surely a computer, for the server, which cannot tell a Mac from an iPad or Linux from an Android
 *  tablet by the browser's name (MIP-4122). Any touch point leaves it to that name: a tablet with a
 *  mouse has them, and so does a Windows laptop with a touch screen, which its name gives away. */
export const isSurelyComputer = (): boolean =>
    typeof navigator !== "undefined" && navigator.maxTouchPoints === 0 && !isTouchDevice();

/** `hasFocus()` stays true while the focus is inside a frame of the page (an HTML note). */
export const isWindowInFront = (): boolean => {
    if (typeof document === "undefined") return true;
    if (document.visibilityState === "hidden") return false;
    return isTouchDevice() || document.hasFocus();
};

/** In front, and nobody has touched the computer for a while (MIP-4123). `presenceReporter.ts`
 *  keeps it, so that the whole page answers what the server was told. */
let nobodyThere = false;

export const setNobodyThere = (value: boolean): void => {
    nobodyThere = value;
};

export const isWindowInUse = (): boolean => !nobodyThere && isWindowInFront();

/** A part of the page saw the person where the window's own listeners cannot: inside the sandboxed
 *  frame of an HTML note (MIP-4138). `presenceReporter.ts` takes it as it takes a mouse move. */
export const SOMEBODY_HERE_EVENT = "genos:somebody-here";

export const somebodyIsHere = (): void => {
    window.dispatchEvent(new Event(SOMEBODY_HERE_EVENT));
};

// ----- Several Genos windows in one browser -------------------------------------------------
//
// They share one device id and one push subscription, so for the server they are one device. Each
// window hears every event, though, and must know that another one is in use and shows it.
// localStorage is the shared memory: the window that is in use writes its name there.

const KEY = "genos.windowInUse";
/** A window that crashed never takes its name back. The one in use writes it again every
 *  `LOOK_MS` (`presenceReporter.ts`), so a few missed ones mean it is gone. */
const STALE_MS = 10_000;

const WINDOW_ID = Math.random().toString(36).slice(2);

interface Claim {
    id: string;
    at: number;
    inUse: boolean;
}

const read = (): Claim | null => {
    try {
        const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
        return value && typeof value === "object" ? (value as Claim) : null;
    } catch {
        return null;
    }
};

const write = (inUse: boolean): void => {
    try {
        localStorage.setItem(KEY, JSON.stringify({ id: WINDOW_ID, at: Date.now(), inUse }));
    } catch {
        // No storage: windows do not know of each other, and a second card is possible.
    }
};

/** This window is in use (again). */
export const claimInUse = (): void => write(true);

/** This window was left. Another one that claimed it since keeps it. */
export const releaseInUse = (): void => {
    if (read()?.id === WINDOW_ID) write(false);
};

/** Has another window of this browser claimed it after this one? */
export const anotherWindowTookOver = (): boolean => {
    const last = read();
    return !!last && last.id !== WINDOW_ID;
};

/** Is another Genos window of this browser in use now? */
export const isAnotherWindowInUse = (): boolean => {
    const last = read();
    return (
        !!last && last.id !== WINDOW_ID && last.inUse === true && Date.now() - last.at < STALE_MS
    );
};
