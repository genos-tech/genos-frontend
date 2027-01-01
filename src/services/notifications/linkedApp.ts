/**
 * The Mac app and a browser on one computer show one card (MIP-3655).
 *
 * The person links the two once, from the browser's notification settings. While the app runs, the
 * server sends the browser no push and hands the card to the app. Each page asks the server before
 * it raises a card of its own whether the other one takes care of it. Whatever cannot be answered
 * counts as "no": two cards are better than none.
 */
import { getDeviceId } from "../../utils/deviceId";
import { authApi } from "../api";

const LINK = "/user/app-link/";
const RUNS = "/user/presence/app/";
/** Background questions, and the settings row says itself what went wrong. */
const QUIET = { suppressErrorToast: true };
/** A card waits for this answer. */
const ASK_TIMEOUT_MS = 3_000;

type Token = string | null | undefined;

export interface AppLink {
    linked: boolean;
    /** The linked app runs now and shows the cards. */
    running: boolean;
    /** This person has the app: who does not is not shown the setting. */
    appSeen: boolean;
}

/** localStorage: the device id the server last called not linked. A page from another program is
 *  then shown at once, without a question first (MIP-3779). */
const NOT_LINKED_KEY = "genos.appNotLinked";

const rememberLink = (linked: boolean, deviceId: string): void => {
    try {
        if (linked) localStorage.removeItem(NOT_LINKED_KEY);
        else localStorage.setItem(NOT_LINKED_KEY, deviceId);
    } catch {
        // Without storage no page is held back anyway.
    }
};

/** `false` only when the server has said that this browser is not linked. */
export const mayBeLinked = (): boolean => {
    try {
        return localStorage.getItem(NOT_LINKED_KEY) !== getDeviceId();
    } catch {
        return false;
    }
};

export const fetchAppLink = async (token: Token, timeout?: number): Promise<AppLink | null> => {
    try {
        const params = { device_id: getDeviceId() };
        const answer = await authApi(token)?.get<AppLink>(LINK, { params, timeout, ...QUIET });
        if (answer?.data) rememberLink(answer.data.linked, params.device_id);
        return answer?.data ?? null;
    } catch {
        return null;
    }
};

/** The browser asks for the link. Resolves to the code the app has to be opened with. */
export const requestAppLink = async (token: Token): Promise<string | null> => {
    try {
        const body = { device_id: getDeviceId(), side: "browser" };
        const code =
            (await authApi(token)?.post<{ code: string }>(LINK, body, QUIET))?.data.code || null;
        // The app may answer after this page stops asking.
        if (code) rememberLink(true, body.device_id);
        return code;
    } catch {
        return null;
    }
};

/** The app answers with that code. Resolves to whether they are linked. */
export const acceptAppLink = async (token: Token, code: string): Promise<boolean> => {
    try {
        const body = { device_id: getDeviceId(), side: "app", code };
        return !!(await authApi(token)?.post<{ linked: boolean }>(LINK, body, QUIET))?.data.linked;
    } catch {
        return false;
    }
};

export const removeAppLink = async (token: Token): Promise<boolean> => {
    try {
        return !!(await authApi(token)?.delete(LINK, {
            data: { device_id: getDeviceId() },
            ...QUIET,
        }));
    } catch {
        return false;
    }
};

/** The app says that it runs and can show cards, and that `card` came. Resolves to whether a browser
 *  is linked to it; `null`: no answer. */
export const sayAppRuns = async (token: Token, card?: string): Promise<boolean | null> => {
    try {
        const answer = await authApi(token)?.post<{ linked: boolean }>(
            RUNS,
            { device_id: getDeviceId(), card },
            QUIET
        );
        return answer ? answer.data.linked : null;
    } catch {
        return null;
    }
};

/** Who this device was while signed in: a sign-out clears both before it is noticed here. */
export interface SignedInDevice {
    token: string;
    deviceId: string;
}

/** Also as the page goes away, so not through axios (see `clearPresence`). */
const withdraw = (path: string, device: SignedInDevice | null): void => {
    if (!device) return;
    void fetch(`${import.meta.env.VITE_API_BASE_URL}${path}`, {
        method: "DELETE",
        keepalive: true,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${device.token}` },
        body: JSON.stringify({ device_id: device.deviceId }),
    }).catch(() => {
        // The server forgets the app by itself.
    });
};

export const sayAppStopped = (device: SignedInDevice | null): void => withdraw(RUNS, device);

/** A signed-out device has another id the next time, so its link is of no more use. */
export const forgetLinkOf = (device: SignedInDevice | null): void => withdraw(LINK, device);

export interface ElsewhereQuestion {
    /** Only if this very card went to the app. */
    tag?: string;
    /** This browser was left a moment ago: only if the person went to the app. */
    justLeft?: boolean;
}

/** Does the other one take care of this card? */
export const isShownElsewhere = async (
    token: Token,
    { tag, justLeft }: ElsewhereQuestion
): Promise<boolean> => {
    try {
        const params = {
            device_id: getDeviceId(),
            ...(tag ? { tag } : {}),
            ...(justLeft ? { just_left: "1" } : {}),
        };
        const answer = await authApi(token)?.get<{ quiet: boolean }>(RUNS, {
            params,
            timeout: ASK_TIMEOUT_MS,
            ...QUIET,
        });
        return answer?.data.quiet === true;
    } catch {
        return false;
    }
};

// ---- Opening the app from the browser ----

const PARAM = "linkBrowser";
const PENDING_KEY = "genos.linkBrowser";

/** The address that makes the app show `path`, a page of the workspace. */
export const appLink = (path: string): string =>
    `dev.genosai.desktop:/open?path=${encodeURIComponent(path)}`;

/** The app opens this page of its own. The code works once, for the same person. */
export const openApp = (code: string): void => {
    window.location.assign(appLink(`/workspace?${PARAM}=${encodeURIComponent(code)}`));
};

/** The app was opened to be linked. Kept for this window: a sign-in may come in between. */
export const noteLinkRequest = (): void => {
    try {
        const url = new URL(window.location.href);
        const code = url.searchParams.get(PARAM);
        if (!window.genosDesktop || !code) return;
        sessionStorage.setItem(PENDING_KEY, code);
        url.searchParams.delete(PARAM);
        window.history.replaceState(window.history.state, "", url);
    } catch {
        // Without storage the person presses the button again.
    }
};

export const takeLinkRequest = (): string | null => {
    try {
        const code = sessionStorage.getItem(PENDING_KEY);
        sessionStorage.removeItem(PENDING_KEY);
        return code;
    } catch {
        return null;
    }
};

// ---- Cards the server hands to the app ----

/** What a browser would get as a push. */
export interface HandedCard {
    /** The app says that this one came; without its word the browser gets the push. */
    id: string;
    /** The device ids of the apps it is for: another computer's app hears it too. */
    apps: string[];
    tag: string;
    title: string;
    body: string;
    url: string;
    icon: string | null;
    /** The chat message it is about: the tag then names the chat or an activity. */
    messageId: string | null;
}

const cardListeners = new Set<(card: HandedCard) => void>();

export const appCardArrived = (card: HandedCard): void => {
    if (!card?.tag || !card.title || !card.apps?.includes(getDeviceId())) return;
    for (const listener of [...cardListeners]) listener(card);
};

export const onAppCard = (listener: (card: HandedCard) => void): (() => void) => {
    cardListeners.add(listener);
    return () => cardListeners.delete(listener);
};
