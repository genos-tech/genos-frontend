/**
 * A Genos link clicked in another program opens in the Mac app (MIP-3779).
 *
 * Only in a browser that is linked to the app (MIP-3655), while the app runs. It is decided once,
 * about the address this page was loaded with, and only if that address came from outside Genos.
 * The browser cannot tell whether the app opened, so the page goes on as usual and says what it
 * asked for.
 *
 * "The app runs" is its presence: its own notifications are on and it is connected. With the app's
 * notifications off, links stay in the browser.
 *
 * What cannot be told apart from a link of another program, and so also goes to the app: an address
 * of one item that is typed, pasted, or taken from a bookmark or the browser's history into a new
 * tab.
 */
import { appLink, fetchAppLink } from "./linkedApp";
import { isTouchDevice } from "./windowInUse";

/** localStorage: "off" when the person turned it off in this browser. */
const SWITCH_KEY = "genos.openLinksInApp";
/** sessionStorage: this tab has shown Genos. A reload, a return from another site (sign-in, billing,
 *  a connected account), a restored or a duplicated tab all find it. */
const TAB_KEY = "genos.tabHasShownGenos";
/** localStorage: addresses Genos itself is opening, perhaps in another tab. */
const OWN_KEY = "genos.openedByGenos";
/** How long such a note counts: long enough for a new tab to load its page. */
export const OWN_LINK_MS = 30_000;
/** Later than this after the load began, the person has long been looking at the page. */
export const TOO_LATE_MS = 8_000;
const ASK_TIMEOUT_MS = 3_000;

/** The service worker marks an address it opens for a clicked notification (`public/sw.js`). */
export const NOTIFICATION_HASH = "#from-notification";

// ---- The person's switch ----

export const opensLinksInApp = (): boolean => {
    try {
        return localStorage.getItem(SWITCH_KEY) !== "off";
    } catch {
        return false;
    }
};

export const setOpensLinksInApp = (on: boolean): void => {
    try {
        if (on) localStorage.removeItem(SWITCH_KEY);
        else localStorage.setItem(SWITCH_KEY, "off");
    } catch {
        // Without storage nothing is handed over anyway.
    }
};

// ---- Which addresses are one item ----

const NUMBER = "\\d{1,15}";
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const ID = `(?:${NUMBER}|${UUID})`;
const CHAT = "(?:dm|gm|pm|mdm)";

const TASK = new RegExp(
    `^/workspace/tasks/project/${NUMBER}/(?:task/${NUMBER}(?:/comment/${NUMBER})?|milestone/${NUMBER})/?$`
);
const shapes = (...paths: string[]) => paths.map((path) => new RegExp(`^${path}/?$`, "i"));
const NOTES = shapes(
    `/workspace/notes/(?:my|shared|team)/${NUMBER}`,
    `/workspace/notes/task/project/${NUMBER}/(?:task/${NUMBER}/)?note/${NUMBER}`,
    `/workspace/notes/chat/${CHAT}/${ID}/thread/${ID}/note/${NUMBER}`
);
const CHATS = shapes(
    `/workspace/chat/${CHAT}/${ID}(?:/thread/${ID})?(?:/(?:message|comment)/${ID})?`,
    `/workspace/v3/${UUID}(?:/t/${UUID})?`
);
/** The queries an item's address can have: the changes to show in a task's activity, and the one
 *  block or comment thread of a note ("Copy link to block", `noteTarget.ts`). */
const ACTIVITY = /^\?activity=\d{1,15}(?:(?:,|%2C)\d{1,15})?$/i;
const NOTE_TARGET = /^\?(?:block|comment)=[A-Za-z0-9_-]{1,64}$/;

/**
 * An address of one task, milestone, note, chat, thread, message or comment, in exactly the shapes
 * the app and the server write. Anything else is left alone, so that no code or token in an address
 * can go into the link to the app. The app drops a `#…`, so an address with one stays here: it
 * would not arrive whole.
 */
export const isOneItem = (pathname: string, search: string, hash: string): boolean => {
    if (hash) return false;
    if (TASK.test(pathname)) return search === "" || ACTIVITY.test(search);
    if (NOTES.some((shape) => shape.test(pathname))) {
        return search === "" || NOTE_TARGET.test(search);
    }
    return search === "" && CHATS.some((shape) => shape.test(pathname));
};

// ---- What Genos opens itself ----

interface OwnLink {
    to: string;
    at: number;
}

const ownLinks = (): OwnLink[] => {
    try {
        const kept = JSON.parse(localStorage.getItem(OWN_KEY) ?? "[]") as OwnLink[];
        return kept.filter((link) => Date.now() - link.at < OWN_LINK_MS);
    } catch {
        return [];
    }
};

/** Genos is about to open `url`. Much of the app's links send no referrer, so the new tab could not
 *  tell by itself where its address came from. */
export const noteOwnLink = (url: string): void => {
    try {
        const { origin, pathname, search } = new URL(url, window.location.href);
        if (origin !== window.location.origin || !pathname.startsWith("/workspace/")) return;
        const to = pathname + search;
        const others = ownLinks().filter((link) => link.to !== to);
        const kept = [...others.slice(-19), { to, at: Date.now() }];
        localStorage.setItem(OWN_KEY, JSON.stringify(kept));
    } catch {
        // Without storage nothing is handed over anyway.
    }
};

/** Every way a link of the page can be followed: a click with any button or key, the context menu,
 *  a drag to the tab bar, and `window.open` (the editor's links). */
export const watchOwnLinks = (): void => {
    const onLink = (event: Event) => {
        const anchor = event
            .composedPath()
            .find((node): node is HTMLAnchorElement => node instanceof HTMLAnchorElement);
        if (anchor?.href) noteOwnLink(anchor.href);
    };
    for (const type of ["mousedown", "click", "auxclick", "contextmenu", "dragstart"]) {
        // On the window and capturing: before anything in the page can stop the event.
        window.addEventListener(type, onLink, true);
    }
    const open = window.open;
    window.open = (url, ...rest) => {
        if (url) noteOwnLink(String(url));
        return open.call(window, url, ...rest);
    };
};

// ---- The page load ----

export interface Arrival {
    /** Path and query, as loaded. */
    path: string;
    /** The person has begun to use the page: it is theirs now. */
    used: boolean;
}

const USE_EVENTS = ["pointerdown", "keydown", "wheel", "touchstart"];
let arrival: Arrival | null = null;
let stopWatching = () => {};

/** Mark `from` as used at the person's first press, key or scroll. */
const watchUse = (from: Arrival) => {
    const onUse = () => (from.used = true);
    for (const type of USE_EVENTS) window.addEventListener(type, onUse, true);
    return () => {
        for (const type of USE_EVENTS) window.removeEventListener(type, onUse, true);
    };
};

const sameSite = (address: string): boolean => {
    try {
        return window.location.origin === new URL(address).origin;
    } catch {
        return false;
    }
};

const openedByOwnPage = (): boolean => {
    try {
        // Another site's window cannot be read, which throws: that one is not Genos.
        return !!window.opener && window.location.origin === window.opener.location.origin;
    } catch {
        return false;
    }
};

/** Is this load an item's address that came from outside Genos? */
const readArrival = (): Arrival | null => {
    try {
        const { pathname, search, hash } = window.location;
        const seen = sessionStorage.getItem(TAB_KEY) !== null;
        sessionStorage.setItem(TAB_KEY, "1");
        if (hash === NOTIFICATION_HASH) {
            window.history.replaceState(window.history.state, "", pathname + search);
            return null;
        }
        if (seen) return null;
        // The app itself, a screen of the phone app, a frame, a phone or a tablet.
        if (window.genosDesktop || window.ReactNativeWebView || window.self !== window.top) {
            return null;
        }
        if (isTouchDevice()) return null;
        // Not a reload, Back or Forward.
        const [load] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
        if (load?.type !== "navigate") return null;
        if (sameSite(document.referrer) || openedByOwnPage()) return null;
        // Signed out, the person signs in first: by then this is not "clicking a link" any more.
        if (localStorage.getItem("isSigningIn") !== "yes" || !opensLinksInApp()) return null;
        if (!isOneItem(pathname, search, hash)) return null;
        if (ownLinks().some((link) => link.to === pathname + search)) return null;
        return { path: pathname + search, used: false };
    } catch {
        return null;
    }
};

/** Read the address as the page loads, before the router changes it. */
export const noteArrival = (): void => {
    stopWatching();
    arrival = readArrival();
    stopWatching = arrival ? watchUse(arrival) : () => {};
};

/** The arrival to act on, once per page. */
export const takeArrival = (): Arrival | null => {
    const taken = arrival;
    arrival = null;
    return taken;
};

/** The app is asked only when this browser is linked to it and it runs. */
const appTakes = async (token: string): Promise<"yes" | "no" | "unknown"> => {
    const link = await fetchAppLink(token, ASK_TIMEOUT_MS);
    if (!link) return "unknown";
    return link.linked && link.running ? "yes" : "no";
};

/** Hand the arrival to the app, if this browser is linked to it and it runs. Resolves to whether
 *  the app was asked. */
export const handOver = async (token: string, from: Arrival): Promise<boolean> => {
    if ((await appTakes(token)) !== "yes") return false;
    // A late answer would pull the person away from a page they are reading or using, and a tab
    // nobody looks at was not clicked to be looked at now.
    if (from.used || performance.now() > TOO_LATE_MS) return false;
    if (document.visibilityState !== "visible") return false;
    window.location.assign(appLink(from.path));
    return true;
};

/**
 * The person's own "Open in the app" for the same address. Chrome opens an app once until the page
 * is clicked or typed in, so it can drop the request of `handOver` without a word; this one comes
 * with a click. The browser counts the click for a few seconds, longer than the question takes.
 * `stillWanted`: the person has not closed the notice meanwhile.
 */
export const askAgain = async (
    token: string,
    path: string,
    stillWanted: () => boolean
): Promise<"asked" | "notRunning" | "failed"> => {
    const takes = await appTakes(token);
    if (takes === "unknown") return "failed";
    if (takes === "no") return "notRunning";
    if (stillWanted()) window.location.assign(appLink(path));
    return "asked";
};
