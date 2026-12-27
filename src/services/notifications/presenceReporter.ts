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
 *  - On a computer, no key, mouse, wheel or touch for 3 minutes: the person walked away with the
 *    window in front, so it counts as left (MIP-4123). Not in a huddle, and not while a video or
 *    a sound plays. The next movement beats at once; a movement alone sends nothing.
 */

import { callState } from "../../features/huddle/callStore";
import {
    anotherWindowTookOver,
    claimInUse,
    isTouchDevice,
    isWindowInFront,
    releaseInUse,
    setNobodyThere,
    SOMEBODY_HERE_EVENT,
} from "./windowInUse";

export const BEAT_MS = 45_000;
/** The focus can leave without an event: from a frame of the page to another program. */
export const LOOK_MS = 1_000;
export const LEFT_MS = 4_000;
/** A hidden tab may be put to sleep: only long enough for the next Genos tab to take over. */
export const HIDDEN_MS = 300;
export const AWAY_MS = 3 * 60_000;

/** Not `scroll`: a new message scrolls the chat by itself. */
const INPUT_EVENTS = [
    "keydown",
    "pointerdown",
    "pointermove",
    "wheel",
    "touchstart",
    "touchmove",
    // The mouse or the wheel inside an HTML note's frame (MIP-4138).
    SOMEBODY_HERE_EVENT,
] as const;
const INPUT_OPTIONS = { capture: true, passive: true };

/** Not a call that moved to another device, or one that was lost and is no longer retried. */
const isTalking = (): boolean => {
    const call = callState().call;
    if (!call || call.phase === "moved") return false;
    return !(call.phase === "lost" && call.retriesStopped);
};

/** A video or a sound that plays in the page. A live picture (`srcObject`, such as the camera
 *  preview of a huddle) is not somebody watching. */
const isPlaying = (): boolean =>
    Array.from(document.querySelectorAll<HTMLMediaElement>("video, audio")).some(
        (media) => !media.paused && !media.ended && !media.srcObject
    );

export interface PresenceReporter {
    /** The conversation on screen, as `viewingSurfaceToken` names it. */
    setSurface(surface: string): void;
    /** The team that is open. */
    setTeam(teamId: string): void;
    /** The person has left, but the server was not told yet (or less than `graceMs` ago) and sends
     *  no push. */
    serverHoldsPush(graceMs?: number): boolean;
    stop(): void;
}

export const startPresenceReporter = (options: {
    beat: (surface: string, teamId: string) => void;
    withdraw: () => void;
    /** The window is in use again. */
    used?: () => void;
    surface?: string;
    teamId?: string;
}): PresenceReporter => {
    let surface = options.surface ?? "";
    let teamId = options.teamId ?? "";
    const saying = () => `${teamId} ${surface}`;
    let inUse = false;
    /** What the server holds of this window: what the last beat said, or nothing. */
    let told: string | null = null;
    let withdrawnAt = 0;
    let leaving: ReturnType<typeof setTimeout> | null = null;
    let lastInput = Date.now();
    let wasInFront = false;
    /** The window is in front, and nobody is at it. */
    let away = false;
    let mouseAt = "";

    /** Has the person walked away? Asked only while the window is in front. */
    const hasWalkedAway = (): boolean => {
        // A phone or tablet locks by itself, and it keeps no other phone quiet.
        if (isTouchDevice()) return false;
        // `userActivation`: a click or a key inside a frame (an HTML note) reaches no listener here.
        if (isTalking() || isPlaying() || navigator.userActivation?.isActive) {
            lastInput = Date.now();
        }
        return Date.now() - lastInput >= AWAY_MS;
    };

    const beat = () => {
        claimInUse();
        told = saying();
        options.beat(surface, teamId);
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
        const inFront = isWindowInFront();
        // Coming to the window is something the person did.
        if (inFront && !wasInFront) lastInput = Date.now();
        wasInFront = inFront;
        away = inFront && hasWalkedAway();
        setNobodyThere(away);
        const now = inFront && !away;
        const hidden = document.visibilityState === "hidden";
        if (now && !inUse) {
            inUse = true;
            stay();
            options.used?.();
            if (told !== saying() || anotherWindowTookOver()) beat();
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

    const onInput = (event: Event) => {
        if (event.type === "pointermove") {
            // A browser may report a move while the mouse lies still and the page changes under it.
            const { screenX, screenY } = event as PointerEvent;
            const at = `${screenX},${screenY}`;
            if (at === mouseAt) return;
            mouseAt = at;
        }
        lastInput = Date.now();
        // Back: tell the server now, not at the next look.
        if (away) look();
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
    for (const type of INPUT_EVENTS) window.addEventListener(type, onInput, INPUT_OPTIONS);

    return {
        setSurface(next) {
            if (next === surface) return;
            surface = next;
            if (inUse) beat();
        },
        setTeam(next) {
            if (next === teamId) return;
            teamId = next;
            if (inUse) beat();
        },
        serverHoldsPush: (graceMs = 0) =>
            !inUse && (told !== null || Date.now() - withdrawnAt < graceMs),
        stop() {
            stay();
            releaseInUse();
            setNobodyThere(false);
            clearInterval(beats);
            clearInterval(looks);
            window.removeEventListener("focus", look);
            window.removeEventListener("blur", look);
            window.removeEventListener("pageshow", look);
            window.removeEventListener("pagehide", onPageHide);
            document.removeEventListener("visibilitychange", onVisibility);
            for (const type of INPUT_EVENTS) {
                window.removeEventListener(type, onInput, INPUT_OPTIONS);
            }
        },
    };
};
