/**
 * Who is calling me (MIP-3895): the direct-message huddles that ring, the ones I missed, and the
 * news that a huddle started in another chat.
 *
 * A module store fed by `liveHuddles` (the events and the list the server sends). The cards, the
 * sound and the computer's notification are `HuddleRings`, fetched when there is something to say.
 * This file is on the app's first download.
 */
import { useSyncExternalStore } from "react";

import { isBlockedPerson } from "../safety/blockStore";
import { requestDismiss } from "./huddleApi";
import type { LiveHuddle, MissedHuddle, RingIn } from "./types";

/** A direct-message huddle rings this long. genos-api holds the push as long. */
export const RING_MS = 30_000;
const DIRECT = 1;

/** A Web Lock held by a tab while it is in a call: no tab rings over it, and a "Join" tapped in a
 *  notification goes to that tab. `public/sw.js` reads it by the same name. */
export const IN_CALL_LOCK = "genos-huddle-in-call";

export type Ring = {
    huddleId: string;
    channelId: string;
    channelKind: number;
    /** Who started it. */
    callerId: string;
    /** `started`: a huddle outside a direct message, told once and never drawn as a card. */
    state: "ringing" | "missed" | "started";
    /** When the ringing stops, by this computer's clock. */
    until: number;
    /** The call still runs, so it can still be joined. */
    live: boolean;
    /** Shows without sound or notification: the same person called again and again (MIP-3953). */
    quiet: boolean;
    /** Somebody rang me into a call that was running (MIP-3965). */
    ringId?: string;
};

/** A tap on "Join" in a notification: join this chat's huddle. */
export type JoinRequest = { channelId: string };

type Snapshot = { readonly rings: readonly Ring[]; readonly join: JoinRequest | null };

const EMPTY: Snapshot = { rings: [], join: null };

let snapshot: Snapshot = EMPTY;
/** Huddles that never ring here (again): answered, declined, closed. */
const done = new Set<string>();
/** Huddles the server calls quiet for me. */
const quiet = new Set<string>();
/** Rings offered here already: every read of the list names a ring while it lasts. */
const heard = new Set<string>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const listeners = new Set<() => void>();

const publish = (next: Snapshot) => {
    snapshot = next;
    for (const listener of listeners) listener();
};

const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

const stopTimer = (huddleId: string) => {
    clearTimeout(timers.get(huddleId));
    timers.delete(huddleId);
};

const find = (huddleId: string) => snapshot.rings.find((ring) => ring.huddleId === huddleId);

const change = (huddleId: string, patch: Partial<Ring>) =>
    publish({
        ...snapshot,
        rings: snapshot.rings.map((r) => (r.huddleId === huddleId ? { ...r, ...patch } : r)),
    });

const drop = (huddleId: string) => {
    stopTimer(huddleId);
    if (!find(huddleId)) return;
    publish({ ...snapshot, rings: snapshot.rings.filter((r) => r.huddleId !== huddleId) });
};

/** One card for a chat: a new huddle there takes the place of an older one's notice. */
const add = (ring: Ring) => {
    for (const other of snapshot.rings) {
        if (other.channelId === ring.channelId) stopTimer(other.huddleId);
    }
    publish({
        ...snapshot,
        rings: [ring, ...snapshot.rings.filter((r) => r.channelId !== ring.channelId)],
    });
    if (ring.state !== "ringing") return;
    timers.set(
        ring.huddleId,
        setTimeout(() => change(ring.huddleId, { state: "missed" }), ring.until - Date.now())
    );
};

/**
 * A huddle that I am not in. `ageMs`: since it started, by the server. `isNews`: it started just
 * now (an event), and not: it was found running (the list), which says nothing for a group.
 */
export const offerHuddle = (
    huddle: LiveHuddle,
    myUserId: string,
    ageMs: number,
    isNews: boolean
): void => {
    const { huddleId, channelId, channelKind, participants } = huddle;
    const callerId = participants[0]?.userId;
    if (!channelKind || !callerId) return;
    if (done.has(huddleId) || find(huddleId)) return;
    if (participants.some((person) => person.userId === myUserId)) {
        done.add(huddleId);
        return;
    }
    if (isBlockedPerson(callerId)) return;
    const until = Date.now() + RING_MS - ageMs;
    const state =
        channelKind !== DIRECT ? "started" : until > Date.now() ? "ringing" : ("missed" as const);
    if (state === "started" && !isNews) return;
    const isQuiet = quiet.has(huddleId);
    add({ huddleId, channelId, channelKind, callerId, state, until, live: true, quiet: isQuiet });
};

/** Somebody in the call rings me in: it rings whatever this huddle was to me before. */
export const offerRing = (huddle: LiveHuddle, ring: RingIn, myUserId: string): void => {
    const { huddleId, channelId, channelKind, participants } = huddle;
    const { ringId, callerId, quiet: isQuiet } = ring;
    const until = Date.now() + RING_MS - ring.ageSeconds * 1000;
    if (!channelKind || heard.has(ringId) || until <= Date.now()) return;
    heard.add(ringId);
    if (participants.some((person) => person.userId === myUserId)) return;
    if (isBlockedPerson(callerId)) return;
    done.delete(huddleId);
    stopTimer(huddleId);
    add({
        huddleId,
        channelId,
        channelKind,
        callerId,
        state: "ringing",
        until,
        live: true,
        quiet: isQuiet,
        ringId,
    });
};

/** The huddles running now changed. Answered anywhere: over. Everybody gone: missed. */
export const followHuddles = (
    byChannel: ReadonlyMap<string, LiveHuddle>,
    myUserId: string
): void => {
    for (const ring of snapshot.rings) {
        const huddle = byChannel.get(ring.channelId);
        const isRunning = huddle?.huddleId === ring.huddleId;
        if (isRunning && huddle.participants.some((person) => person.userId === myUserId)) {
            done.add(ring.huddleId);
            drop(ring.huddleId);
        } else if (!isRunning && ring.state === "started") {
            // News that nobody has told yet, of a huddle that is over: nothing was missed.
            drop(ring.huddleId);
        } else if (!isRunning && ring.live) {
            stopTimer(ring.huddleId);
            change(ring.huddleId, { state: "missed", live: false });
        }
    }
};

/** The direct-message huddles that ended without me, as the server lists them. */
export const noteMissed = (missed: readonly MissedHuddle[]): void => {
    // Oldest first, so that the newest one of a chat is the one that stays.
    for (const { huddleId, channelId, callerId } of [...missed].reverse()) {
        if (done.has(huddleId) || find(huddleId) || isBlockedPerson(callerId)) continue;
        // A newer huddle of that chat is already here.
        if (snapshot.rings.some((r) => r.channelId === channelId && r.live)) continue;
        add({
            huddleId,
            channelId,
            channelKind: DIRECT,
            callerId,
            state: "missed",
            until: 0,
            live: false,
            quiet: false,
        });
    }
};

/** Said by the live list, before its huddles are offered. */
export const noteQuiet = (huddleIds: readonly string[]): void => {
    for (const huddleId of huddleIds) quiet.add(huddleId);
};

/** Declined or closed on another tab or device. */
export const noteDismissed = (huddleIds: readonly string[]): void => {
    for (const huddleId of huddleIds) {
        done.add(huddleId);
        drop(huddleId);
    }
};

/** Over for this page: joined, or the news was told. */
export const closeRing = (huddleId: string): void => {
    done.add(huddleId);
    drop(huddleId);
};

/** "Not now", or closing a missed notice: my other tabs and devices hear it from the server. */
export const dismissRing = (huddleId: string, accessToken: string | null): void => {
    closeRing(huddleId);
    // Not heard: it rings or shows again after a reload, which is better than an error toast.
    void requestDismiss(accessToken, huddleId).catch(() => {});
};

export const askToJoin = (channelId: string): void =>
    publish({ ...snapshot, join: { channelId } });
export const joinAsked = (): void => publish({ ...snapshot, join: null });

/** Signed out, another person, or huddles off. */
export const resetRings = (): void => {
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
    done.clear();
    quiet.clear();
    heard.clear();
    if (snapshot !== EMPTY) publish(EMPTY);
};

export const ringState = (): Snapshot => snapshot;

export const useRings = (): Snapshot => useSyncExternalStore(subscribe, () => snapshot);
