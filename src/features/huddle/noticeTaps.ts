/**
 * A tap on a huddle's notification (MIP-3895), passed on by the service worker (`public/sw.js`).
 * The app is not loaded again: a call that runs would be cut.
 */
import { requestAppNavigate } from "../../services/appNavigate";
import { huddleSession } from "./liveHuddles";
import { askToJoin, dismissRing } from "./ringing";

/** Where the service worker leaves a "Join" for a page it has yet to open. Only code of this site
 *  can write there, so no link can put a person into a call. */
const JOIN_CACHE = "huddle-join";
const JOIN_KEY = "/__huddle-join";
/** Older than this, the person has moved on. */
const JOIN_STALE_MS = 60_000;

type Tap = { type?: string; action?: string; channelId?: string; huddleId?: string; url?: string };

const onTap = ({ action, channelId, huddleId, url }: Tap) => {
    if (action === "dismiss") {
        if (huddleId) dismissRing(huddleId, huddleSession()?.accessToken ?? null);
        return;
    }
    // `requestAppNavigate` takes in-app paths only.
    if (url) {
        const { pathname, search } = new URL(url, window.location.origin);
        requestAppNavigate(pathname + search);
    }
    if (action === "join" && channelId) askToJoin(channelId);
};

/** The "Join" that opened this page, read once. */
const takeKeptJoin = async (): Promise<void> => {
    if (typeof caches === "undefined") return;
    const cache = await caches.open(JOIN_CACHE);
    const kept = await cache.match(JOIN_KEY);
    if (!kept) return;
    await cache.delete(JOIN_KEY);
    const { channelId, at } = (await kept.json()) as { channelId?: string; at?: number };
    if (channelId && at && Date.now() - at < JOIN_STALE_MS) askToJoin(channelId);
};

export const listenForNoticeTaps = (): (() => void) => {
    const onMessage = (event: MessageEvent<Tap>) => {
        if (event.data?.type === "huddle-notice") onTap(event.data);
    };
    const worker = typeof navigator !== "undefined" ? navigator.serviceWorker : undefined;
    worker?.addEventListener("message", onMessage);
    void takeKeptJoin().catch(() => {});
    return () => worker?.removeEventListener("message", onMessage);
};
