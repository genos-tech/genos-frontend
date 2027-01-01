/**
 * Reactions and raised hands (MIP-3964). They travel as LiveKit data messages between the people in
 * the call, and are kept in this tab only while the call runs.
 */
import { useSyncExternalStore } from "react";

export const REACTIONS = ["👍", "👏", "🎉", "😂", "❤️", "🤔"] as const;
export type Reaction = (typeof REACTIONS)[number];

/** How long a reaction shows on a face. */
export const REACTION_MS = 4000;
/** One answer to the same person's question in this time. */
const ANSWER_EVERY_MS = 1000;
/** Ours are far shorter. */
const MAX_BYTES = 100;
/**
 * What is said right after joining arrives before the others have been told who joined, and is
 * dropped there: more than two seconds on a server of our own. So it is said again (MIP-4055).
 */
const SAY_AGAIN_MS = [2000, 5000];

export type Signals = {
    /** The server lets this call send them. */
    canSend: boolean;
    myHand: boolean;
    /** Whose hand is up, of the others: `CallPerson.id`. */
    hands: ReadonlySet<string>;
    /** By `CallPerson.id`; mine under `MINE`. */
    reactions: ReadonlyMap<string, Reaction>;
};

export const MINE = "me";

/** The part of the room this needs. */
export type SignalLine = {
    canSend: () => boolean;
    /** To everybody in the call, or to the one named. */
    send: (data: Uint8Array, to?: string) => Promise<void>;
};

type Message = { t: "react"; e: Reaction } | { t: "hand"; up: boolean } | { t: "ask" };

const NONE: Signals = { canSend: false, myHand: false, hands: new Set(), reactions: new Map() };

let state = NONE;
let line: SignalLine | null = null;
const listeners = new Set<() => void>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const answered = new Map<string, number>();
let again: ReturnType<typeof setTimeout>[] = [];

const set = (patch: Partial<Signals>) => {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
};

const send = (message: Message, to?: string) => {
    if (!line?.canSend()) return;
    // A message that did not go out is not worth a word to the person.
    void line.send(new TextEncoder().encode(JSON.stringify(message)), to).catch(() => {});
};

const hand = (id: string, up: boolean) => {
    if (state.hands.has(id) === up) return;
    const hands = new Set(state.hands);
    if (up) hands.add(id);
    else hands.delete(id);
    set({ hands });
};

const unshow = (id: string) => {
    clearTimeout(timers.get(id));
    timers.delete(id);
    if (!state.reactions.has(id)) return;
    const reactions = new Map(state.reactions);
    reactions.delete(id);
    set({ reactions });
};

const show = (id: string, emoji: Reaction) => {
    clearTimeout(timers.get(id));
    timers.set(
        id,
        setTimeout(() => unshow(id), REACTION_MS)
    );
    set({ reactions: new Map(state.reactions).set(id, emoji) });
};

/** In the call, at first or again: who has a hand up, and here is mine. */
export const signalsConnected = (next: SignalLine): void => {
    line = next;
    again.forEach(clearTimeout);
    set({ canSend: next.canSend(), hands: new Set() });
    const say = () => {
        send({ t: "ask" });
        if (state.myHand) send({ t: "hand", up: true });
    };
    say();
    again = SAY_AGAIN_MS.map((ms) => setTimeout(say, ms));
};

export const signalsArrived = (id: string): void => {
    if (state.myHand) send({ t: "hand", up: true }, id);
};

export const signalsGone = (id: string): void => {
    hand(id, false);
    unshow(id);
    answered.delete(id);
};

/** A message from somebody in the call. Anything that is not exactly ours is dropped. */
export const signalsReceived = (from: string, data: Uint8Array): void => {
    if (data.byteLength > MAX_BYTES) return;
    let message: Record<string, unknown>;
    try {
        message = JSON.parse(new TextDecoder().decode(data)) as Record<string, unknown>;
    } catch {
        return;
    }
    if (message?.t === "react" && REACTIONS.includes(message.e as Reaction)) {
        show(from, message.e as Reaction);
    } else if (message?.t === "hand" && typeof message.up === "boolean") {
        hand(from, message.up);
    } else if (message?.t === "ask" && state.myHand) {
        if (Date.now() - (answered.get(from) ?? 0) < ANSWER_EVERY_MS) return;
        answered.set(from, Date.now());
        send({ t: "hand", up: true }, from);
    }
};

export const react = (emoji: Reaction): void => {
    if (!line?.canSend()) return;
    show(MINE, emoji);
    send({ t: "react", e: emoji });
};

export const raiseHand = (up: boolean): void => {
    if (!line?.canSend()) return;
    set({ myHand: up });
    send({ t: "hand", up });
};

const clearShown = () => {
    again.forEach(clearTimeout);
    timers.forEach(clearTimeout);
    timers.clear();
    answered.clear();
};

/** The connection is gone. My hand stays up, and is said again when I am back. */
export const signalsLost = (): void => {
    line = null;
    clearShown();
    set({ canSend: false, hands: new Set(), reactions: new Map() });
};

/** The call is over here. */
export const resetSignals = (): void => {
    line = null;
    clearShown();
    set(NONE);
};

export const signals = (): Signals => state;

const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

export const useSignals = <T>(select: (s: Signals) => T): T =>
    useSyncExternalStore(subscribe, () => select(state));

export const useHandUp = (person: { id: string; isMe: boolean }): boolean =>
    useSignals((s) => (person.isMe ? s.myHand : s.hands.has(person.id)));
