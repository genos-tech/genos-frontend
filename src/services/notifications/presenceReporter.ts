/**
 * Tells the server whether this browser is in use, so it sends no push to a device whose person
 * works in Genos (MIP-3654). One object owns the timing, because the obvious way (a request for
 * every focus and blur) would send two requests for every glance at another window.
 *
 *  - In use: a beat at once, then every 45 seconds. The server forgets a beat after 90.
 *  - Left: the beat is withdrawn after a short wait. Whoever is back before that costs nothing.
 *    Until it is withdrawn the server sends no push, and the page knows it (`serverHoldsPush`)
 *    and raises the card itself.
 *  - Hidden or closed on a phone: withdrawn at once. The page may be frozen a moment later.
 *  - Another Genos window of this browser took over: nothing to withdraw, that one beats.
 */

import {
    anotherWindowTookOver,
    claimInUse,
    isTouchDevice,
    isWindowInUse,
    releaseInUse,
} from "./windowInUse";

export const BEAT_MS = 45_000;
/** The focus can leave without an event: from a frame of the page to another program. */
export const LOOK_MS = 1_000;
export const LEFT_MS = 4_000;
/** A hidden tab may be put to sleep: only long enough for the next Genos tab to take over. */
export const HIDDEN_MS = 300;

export interface PresenceReporter {
    /** The conversation on screen, as `viewingSurfaceToken` names it. */
    setSurface(surface: string): void;
    /** The person has left, but the server was not told yet (or less than `graceMs` ago) and sends
     *  no push. */
    serverHoldsPush(graceMs?: number): boolean;
    stop(): void;
}

export const startPresenceReporter = (options: {
    beat: (surface: string) => void;
    withdraw: () => void;
    /** The window is in use again. */
    used?: () => void;
    surface?: string;
}): PresenceReporter => {
    let surface = options.surface ?? "";
    let inUse = false;
    /** What the server holds of this window: the surface of the last beat, or nothing. */
    let told: string | null = null;
    let withdrawnAt = 0;
    let leaving: ReturnType<typeof setTimeout> | null = null;

    const beat = () => {
        claimInUse();
        told = surface;
        options.beat(surface);
    };

    const stay = () => {
        if (leaving) clearTimeout(leaving);
        leaving = null;
    };

    const withdraw = () => {
        stay();
        if (told === null) return;
        told = null;
        withdrawnAt = Date.now();
        // The other window's beat stands for this browser now.
        if (!anotherWindowTookOver()) options.withdraw();
    };

    const look = () => {
        const now = isWindowInUse();
        const hidden = document.visibilityState === "hidden";
        if (now && !inUse) {
            inUse = true;
            stay();
            options.used?.();
            if (told !== surface || anotherWindowTookOver()) beat();
            else claimInUse();
        } else if (now) {
            claimInUse();
        } else if (inUse) {
            inUse = false;
            releaseInUse();
            leaving = setTimeout(withdraw, hidden ? HIDDEN_MS : LEFT_MS);
        } else if (hidden && leaving) {
            // Left first, hidden after.
            clearTimeout(leaving);
            leaving = setTimeout(withdraw, HIDDEN_MS);
        }
    };

    const onVisibility = () => {
        look();
        // On a phone the next line of script may never run.
        if (document.visibilityState === "hidden" && isTouchDevice()) withdraw();
    };

    const onPageHide = () => {
        inUse = false;
        releaseInUse();
        withdraw();
    };

    look();
    const beats = setInterval(() => {
        if (inUse) beat();
    }, BEAT_MS);
    const looks = setInterval(look, LOOK_MS);
    // A blur also fires when the focus only moves into a frame of the page: `look` tells.
    window.addEventListener("focus", look);
    window.addEventListener("blur", look);
    window.addEventListener("pageshow", look);
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibility);

    return {
        setSurface(next) {
            if (next === surface) return;
            surface = next;
            if (inUse) beat();
        },
        serverHoldsPush: (graceMs = 0) =>
            !inUse && (told !== null || Date.now() - withdrawnAt < graceMs),
        stop() {
            stay();
            releaseInUse();
            clearInterval(beats);
            clearInterval(looks);
            window.removeEventListener("focus", look);
            window.removeEventListener("blur", look);
            window.removeEventListener("pageshow", look);
            window.removeEventListener("pagehide", onPageHide);
            document.removeEventListener("visibilitychange", onVisibility);
        },
    };
};
