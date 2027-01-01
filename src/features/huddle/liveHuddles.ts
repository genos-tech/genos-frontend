/**
 * Which chats have a huddle running now, and whether this person has huddles at all (MIP-3532).
 *
 * The list is read from the server on load, after a reconnect and after a team switch; in between
 * the socket events keep it right. An event names everybody in the huddle, so the last one wins.
 */
import { useSyncExternalStore } from "react";

import { getMyProfile } from "../admin/services/getMyProfile";
import { inWebPart } from "../webPart/webPart";
import { fetchLiveHuddles } from "./huddleApi";
import {
    followHuddles,
    noteDismissed,
    noteMissed,
    noteQuiet,
    offerHuddle,
    offerRing,
    resetRings,
} from "./ringing";
import type { LiveHuddle } from "./types";

type Snapshot = {
    /** False while the server has huddles off, for a demo visitor, and until both are known. */
    readonly on: boolean;
    readonly byChannel: ReadonlyMap<string, LiveHuddle>;
    /** False when my plan only lets me join (MIP-4072). */
    readonly canStart: boolean;
};

export type HuddleSession = { accessToken: string; userId: string };

const EMPTY: Snapshot = { on: false, byChannel: new Map(), canStart: true };
const DIRECT = 1;
/** A server with huddles off is not asked again on every reconnect. */
const OFF_FOR_MS = 10 * 60_000;

let snapshot: Snapshot = EMPTY;
let session: HuddleSession | null = null;
let offUntil = 0;
/** The demo has no huddles. Asked once per person, and only where huddles are on. */
let visitor: { userId: string; isDemo: boolean } | null = null;
let running: Promise<void> | null = null;
let askAgain = false;
/** Chats an event named while the list was on its way: the event is newer. */
let named: Set<string> | null = null;
/** Huddles known to be over, so a lost connection does not start a new one in their place. */
const over = new Set<string>();
const listeners = new Set<() => void>();

const publish = (next: Snapshot) => {
    snapshot = next;
    for (const listener of listeners) listener();
    if (next.on && session) followHuddles(next.byChannel, session.userId);
    else resetRings();
};

export const subscribeLiveHuddles = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

export const huddleSession = (): HuddleSession | null => session;

/** Who is signed in. Another person, or nobody, starts from nothing. */
export const setHuddleSession = (next: HuddleSession | null): void => {
    const samePerson = session?.userId === next?.userId;
    session = next;
    if (samePerson) return;
    offUntil = 0;
    visitor = null;
    over.clear();
    resetRings();
    if (snapshot !== EMPTY) publish(EMPTY);
};

const isDemoVisitor = async ({ accessToken, userId }: HuddleSession): Promise<boolean> => {
    if (visitor?.userId === userId) return visitor.isDemo;
    // No answer: treat them as anybody else. The server refuses a demo visitor by itself.
    const profile = await getMyProfile(accessToken);
    if (profile) visitor = { userId, isDemo: profile.isDemo };
    return profile?.isDemo ?? false;
};

const read = async (): Promise<void> => {
    const asked = session;
    if (!asked) return;
    const events = new Set<string>();
    named = events;
    try {
        const list = await fetchLiveHuddles(asked.accessToken);
        const on = list !== "off" && !(await isDemoVisitor(asked));
        if (session?.userId !== asked.userId) return;
        if (list === "off" || !on) {
            offUntil = Date.now() + OFF_FOR_MS;
            if (snapshot !== EMPTY) publish(EMPTY);
            return;
        }
        const next = new Map(list.huddles.map((huddle) => [huddle.channelId, huddle]));
        for (const channelId of events) {
            const newer = snapshot.byChannel.get(channelId);
            // An event does not say how many fit; the list does.
            const maxParticipants = newer?.maxParticipants ?? next.get(channelId)?.maxParticipants;
            if (newer) next.set(channelId, { ...newer, maxParticipants });
            else next.delete(channelId);
        }
        noteDismissed(list.dismissed);
        noteQuiet(list.quiet);
        publish({ on: true, byChannel: next, canStart: list.canStart !== false });
        for (const huddle of next.values()) {
            if (huddle.ageSeconds === undefined) continue;
            offerHuddle(huddle, asked.userId, huddle.ageSeconds * 1000, false);
        }
        for (const ring of list.rings) {
            const huddle = [...next.values()].find((h) => h.huddleId === ring.huddleId);
            if (huddle) offerRing(huddle, ring, asked.userId);
        }
        noteMissed(list.missed);
    } catch {
        // The markers stay as they were; the next reconnect or team switch reads again.
    } finally {
        if (named === events) named = null;
    }
};

/** Reads the list. Asked while a read is on its way, it reads once more after it. */
export const refreshLiveHuddles = (): Promise<void> => {
    // A screen of the phone app shows no chat, so no huddle either (MIP-3743).
    if (!session || Date.now() < offUntil || inWebPart()) return Promise.resolve();
    if (running) {
        askAgain = true;
        return running;
    }
    running = (async () => {
        do {
            askAgain = false;
            await read();
        } while (askAgain && Date.now() >= offUntil);
    })().finally(() => {
        running = null;
    });
    return running;
};

const put = (channelId: string, huddle: LiveHuddle | null) => {
    named?.add(channelId);
    const next = new Map(snapshot.byChannel);
    if (huddle) next.set(channelId, huddle);
    else next.delete(channelId);
    publish({ ...snapshot, byChannel: next });
};

/** `huddle.started` and `huddle.updated`: everybody who is in it now. */
export const noteHuddle = (huddle: LiveHuddle): void => {
    if (!huddle?.channelId || over.has(huddle.huddleId)) return;
    const known = snapshot.byChannel.get(huddle.channelId);
    if (huddle.participants.length === 0) {
        // Nobody in it: no marker. An older huddle's last word does not touch the one that runs.
        if (known?.huddleId === huddle.huddleId) put(huddle.channelId, null);
        return;
    }
    put(huddle.channelId, {
        ...huddle,
        maxParticipants: huddle.maxParticipants ?? known?.maxParticipants,
    });
};

/** `huddle.started`: news, so it rings. */
export const noteHuddleStarted = (huddle: LiveHuddle): void => {
    noteHuddle(huddle);
    const asked = session;
    if (!snapshot.on || !asked) return;
    const offer = () => {
        // Over, or another person signed in, while the server was asked.
        if (session?.userId !== asked.userId || !snapshot.on || over.has(huddle.huddleId)) return;
        if (snapshot.byChannel.get(huddle.channelId)?.huddleId !== huddle.huddleId) return;
        offerHuddle(huddle, asked.userId, 0, true);
    };
    // Only the server knows whether a call of a direct message is quiet for me (MIP-3953).
    const forMe =
        huddle?.channelKind === DIRECT &&
        !huddle.participants.some((person) => person.userId === asked.userId);
    if (forMe) void refreshLiveHuddles().then(offer);
    else offer();
};

/** `huddle.ring`: somebody rings me into a call. The list says who, and whether quietly. */
export const noteRung = (): void => {
    void refreshLiveHuddles();
};

/** `huddle.ended`. */
export const noteHuddleEnded = ({
    huddleId,
    channelId,
}: Pick<LiveHuddle, "huddleId" | "channelId">): void => {
    over.add(huddleId);
    if (snapshot.byChannel.get(channelId)?.huddleId === huddleId) put(channelId, null);
    else named?.add(channelId);
};

/** I left: my picture goes at once, the server's own word follows. */
export const noteILeft = (channelId: string): void => {
    const known = snapshot.byChannel.get(channelId);
    if (!known || !session) return;
    const { userId } = session;
    noteHuddle({ ...known, participants: known.participants.filter((p) => p.userId !== userId) });
};

export const liveHuddleIn = (channelId: string): LiveHuddle | undefined =>
    snapshot.byChannel.get(channelId);
/** Does my plan let me start a huddle? */
export const canStartHuddles = (): boolean => snapshot.canStart;
export const isHuddleOver = (huddleId: string): boolean => over.has(huddleId);

/** Does this person have huddles? */
export const useHuddlesOn = (): boolean =>
    useSyncExternalStore(subscribeLiveHuddles, () => snapshot.on);

/** The huddle running in this chat, or undefined. */
export const useLiveHuddle = (channelId: string): LiveHuddle | undefined =>
    useSyncExternalStore(subscribeLiveHuddles, () =>
        snapshot.on ? snapshot.byChannel.get(channelId) : undefined
    );

/** Tests only: the store outlives a render tree. */
export const resetLiveHuddles = (): void => {
    session = null;
    offUntil = 0;
    visitor = null;
    running = null;
    askAgain = false;
    named = null;
    over.clear();
    resetRings();
    publish(EMPTY);
};
