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

export const fetchAppLink = async (token: Token): Promise<AppLink | null> => {
    try {
        const params = { device_id: getDeviceId() };
        const answer = await authApi(token)?.get<AppLink>(LINK, { params, ...QUIET });
        return answer?.data ?? null;
    } catch {
        return null;
    }
};

/** The browser asks for the link, the app answers. Resolves to whether the server took it. */
export const requestAppLink = async (token: Token, side: "browser" | "app"): Promise<boolean> => {
    try {
        const answer = await authApi(token)?.post<{ linked: boolean }>(
            LINK,
            { device_id: getDeviceId(), side },
            QUIET
        );
        return !!answer && (side === "browser" || answer.data.linked);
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

/** The app says that it runs and can show cards. Resolves to whether a browser is linked to it;
 *  `null`: no answer. */
export const sayAppRuns = async (token: Token): Promise<boolean | null> => {
    try {
        const answer = await authApi(token)?.post<{ linked: boolean }>(
            RUNS,
            { device_id: getDeviceId() },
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

/** Does the other one take care of this card? `tag`: only if that very card went to the app. */
export const isShownElsewhere = async (token: Token, tag?: string): Promise<boolean> => {
    try {
        const params = { device_id: getDeviceId(), ...(tag ? { tag } : {}) };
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
/** The app opens this page of its own. No id in it: the browser told the server who it is. */
const APP_ADDRESS = `dev.genosai.desktop:/open?path=${encodeURIComponent(`/workspace?${PARAM}=1`)}`;

export const openApp = (): void => {
    window.location.assign(APP_ADDRESS);
};

/** The app was opened to be linked. Kept for this window: a sign-in may come in between. */
export const noteLinkRequest = (): void => {
    try {
        const url = new URL(window.location.href);
        if (!window.genosDesktop || !url.searchParams.has(PARAM)) return;
        sessionStorage.setItem(PENDING_KEY, "1");
        url.searchParams.delete(PARAM);
        window.history.replaceState(window.history.state, "", url);
    } catch {
        // Without storage the person presses the button again.
    }
};

export const takeLinkRequest = (): boolean => {
    try {
        const asked = sessionStorage.getItem(PENDING_KEY) !== null;
        sessionStorage.removeItem(PENDING_KEY);
        return asked;
    } catch {
        return false;
    }
};

// ---- Cards the server hands to the app ----

/** What a browser would have got as a push. */
export interface HandedCard {
    /** The device ids of the apps it is for: another computer's app hears it too. */
    apps: string[];
    tag: string;
    title: string;
    body: string;
    url: string;
    icon: string | null;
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
