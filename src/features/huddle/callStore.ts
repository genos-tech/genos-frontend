/**
 * The one call this tab is in (MIP-3532). A module store: the headset in a chat header and the
 * call's windows all read it, and it lives on while pages and teams change.
 *
 * This file is on the app's first download. LiveKit and the call screens are not: `huddle.ts`
 * fetches them when somebody opens a huddle.
 */
import { useSyncExternalStore } from "react";

import type { Call } from "./types";

export type CallState = {
    readonly call: Call | null;
    /** The chat whose headset was clicked, until the server answers. */
    readonly joining: string | null;
    /** The chat whose huddle was full when I clicked, and how many fit. */
    readonly full: { channelId: string; maxParticipants: number } | null;
    /** The chat whose huddle I check my camera and microphone for, before I go in. */
    readonly preview: { channelId: string; chatName: string } | null;
    /** I wanted to start a huddle, and my plan only lets me join: the dialog that says so is open. */
    readonly needsPlan: boolean;
};

const IDLE: CallState = {
    call: null,
    joining: null,
    full: null,
    preview: null,
    needsPlan: false,
};

let state: CallState = IDLE;
const listeners = new Set<() => void>();

export const callState = (): CallState => state;

export const setCallState = (patch: Partial<CallState>): void => {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
};

/** Changes the call that runs; nothing when there is none. */
export const patchCall = (patch: Partial<Call>): void => {
    if (state.call) setCallState({ call: { ...state.call, ...patch } });
};

export const subscribeCall = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

/** Is a call running here? A page that reloads itself would cut it. */
export const isInHuddle = (): boolean => state.call !== null && state.call.phase !== "moved";

/** `select` must return something that keeps its identity, such as a field. */
export const useCallState = <T>(select: (s: CallState) => T): T =>
    useSyncExternalStore(subscribeCall, () => select(state));

/** Tests only. */
export const resetCallState = (): void => setCallState(IDLE);
