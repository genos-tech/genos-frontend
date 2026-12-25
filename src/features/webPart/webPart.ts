/**
 * This page shown inside one of the Genos phone app's own screens, a "web part" (MIP-3500).
 *
 * The app opens `/app/workspace/...` (`WebPartEntry`). The page has no cookies there: it asks the
 * app for a short-lived access token, and again when that one runs out. The app keeps the renewal
 * token to itself. The messages are the ones of `shared/web-part.ts` in genos-mobile.
 *
 * In a browser there is no app to talk to, so `inWebPart()` is false and nothing else runs.
 */
import type { BarMessage } from "./appBar";

interface AppBridge {
    postMessage: (message: string) => void;
}

declare global {
    interface Window {
        /** Put there by the app's web view before the page runs. */
        ReactNativeWebView?: AppBridge;
    }
}

export type ToApp =
    /** The page shows what it was opened for. */
    | { type: "ready" }
    | { type: "need-token" }
    /** What the screen was opened for is on it. */
    | { type: "drawn" }
    /** Something this part does not show itself: the app decides where it opens. */
    | { type: "open-link"; url: string }
    /** Done here: the app goes back. */
    | { type: "close" }
    /** The person left a team or deleted the account: the app asks the server what that means. */
    | { type: "account-changed" }
    /** What the app's top bar holds for this page (`appBar.ts`). */
    | BarMessage
    /** A Genos address for the phone's clipboard. */
    | { type: "copy-link"; url: string };

/** The event on `window` that brings the app's answers. */
export const FROM_APP_EVENT = "genos-native";
export const WEB_PART_PREFIX = "/app";
/** Kept for the life of the web view, so a page that starts again still knows where it is. */
export const WEB_PART_MARK = "genos-web-part";
/** Kept beside it when the app's own bar holds the page's title and actions. */
export const WEB_PART_BAR_MARK = "genos-web-part-bar";
const ANSWER_TIMEOUT_MS = 20_000;

const bridge = (): AppBridge | null => {
    const app = typeof window === "undefined" ? undefined : window.ReactNativeWebView;
    return typeof app?.postMessage === "function" ? app : null;
};

export const hasApp = (): boolean => bridge() !== null;

export const inWebPart = (): boolean => {
    if (!hasApp()) return false;
    try {
        return sessionStorage.getItem(WEB_PART_MARK) !== null;
    } catch {
        return false;
    }
};

/**
 * A page of the phone app's web view, also before the entry has run (`inWebPart()` is false until
 * then). The app keeps nothing of the page's storage from one opening to the next, so nothing that
 * is asked once, and nothing that hangs on that answer, belongs here (MIP-3829).
 */
export const inAppWebMode = (pathname: string = window.location.pathname): boolean =>
    inWebPart() || (hasApp() && pathname.startsWith(`${WEB_PART_PREFIX}/`));

/**
 * What the page shows of itself: the whole screen, only a task's or milestone's description, a
 * project's board, a project's page, or the dashboard. A task on one of the last three opens in the
 * app's own screen.
 */
export const WEB_PART_VIEWS = ["screen", "description", "board", "project", "dashboard"] as const;
export type WebPartView = (typeof WEB_PART_VIEWS)[number];

/** `App.css` hides the rest of the page by this attribute (`[data-web-part]`). */
export const showAsWebPart = (view: WebPartView): void => {
    document.documentElement.dataset.webPart = view;
};

export const enterWebPart = (view: WebPartView, appBar = false): void => {
    sessionStorage.setItem(WEB_PART_MARK, view);
    if (appBar) sessionStorage.setItem(WEB_PART_BAR_MARK, "1");
    else sessionStorage.removeItem(WEB_PART_BAR_MARK);
    showAsWebPart(view);
};

export const webPartView = (): WebPartView => {
    const mark = sessionStorage.getItem(WEB_PART_MARK);
    return WEB_PART_VIEWS.find((view) => view === mark) ?? "screen";
};

/** The phone app sells nothing: no price, plan or credit button is drawn inside it. */
export const canBuyHere = (): boolean => !inWebPart();

export const tellApp = (message: ToApp): void => bridge()?.postMessage(JSON.stringify(message));

/** Where a file came from that the page shows from its own memory. */
const sources = new Map<string, string>();

/** Remembers it, so that the app can be handed an address it can fetch itself. */
export const cameFrom = (shown: string, source: string): string => {
    if (shown.startsWith("blob:")) sources.set(shown, source);
    return shown;
};

/** The real address of a file, given the one the page shows it from. */
export const sourceOf = (shown: string): string => sources.get(shown) ?? shown;

/** Hands an address to the app, which opens its own screen for it or the phone's browser. */
export const openInApp = (address: string | URL): void => {
    try {
        tellApp({
            type: "open-link",
            url: new URL(sourceOf(String(address)), window.location.href).href,
        });
    } catch {
        // Not an address: there is nothing to open.
    }
};

/** A short-lived access token, or null when the app has none now (it is offline, say). */
export const tokenFromApp = (): Promise<string | null> =>
    new Promise((resolve) => {
        const settle = (token: string | null) => {
            clearTimeout(timer);
            window.removeEventListener(FROM_APP_EVENT, heard);
            resolve(token);
        };
        const heard = (event: Event) => {
            let answer: { type?: unknown; accessToken?: unknown } | null;
            try {
                answer = JSON.parse(String((event as MessageEvent).data));
            } catch {
                return;
            }
            if (answer?.type === "token" && typeof answer.accessToken === "string") {
                settle(answer.accessToken);
            } else if (answer?.type === "token-unavailable") settle(null);
        };
        const timer = setTimeout(() => settle(null), ANSWER_TIMEOUT_MS);
        window.addEventListener(FROM_APP_EVENT, heard);
        tellApp({ type: "need-token" });
    });
