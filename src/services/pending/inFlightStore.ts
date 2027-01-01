/**
 * Server calls in progress that no single component owns, by key (MIP-4239): a file being
 * downloaded, a note being created. The same key never runs twice at once (the second caller gets
 * the first one's promise), the control that asks can spin meanwhile, and the top bar covers the
 * callers with no control to spin.
 */
import { useSyncExternalStore } from "react";

import { trackPending } from "./pendingStore";

const running = new Map<string, Promise<unknown>>();
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((listener) => listener());

/** A call that never answers gives its key back after this, so its button works again. */
export const IN_FLIGHT_FAILSAFE_MS = 30_000;

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

export const trackOnce = <T>(key: string, start: () => Promise<T>): Promise<T> => {
    const already = running.get(key);
    if (already) return already as Promise<T>;
    const release = () => {
        clearTimeout(failsafe);
        if (running.get(key) !== call) return;
        running.delete(key);
        emit();
    };
    const call: Promise<T> = trackPending(start()).finally(release);
    const failsafe = setTimeout(release, IN_FLIGHT_FAILSAFE_MS);
    running.set(key, call);
    emit();
    return call;
};

/** True while a call whose key starts with `prefix` runs. An empty prefix asks about none. */
export const useInFlight = (prefix: string): boolean =>
    useSyncExternalStore(
        subscribe,
        () => !!prefix && [...running.keys()].some((key) => key.startsWith(prefix)),
        () => false
    );
