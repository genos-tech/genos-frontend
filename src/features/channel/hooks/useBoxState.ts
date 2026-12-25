/**
 * State that belongs to one message box's chat or thread, not to the component drawing it
 * (MIP-3774): staged files, a thread's unsent reply, a send still in flight. It outlives a switch
 * to another chat, and an answer arriving after the switch lands where it was sent from.
 * In memory only; the chat screens drop it when they close.
 */

import { useCallback, useState, useSyncExternalStore } from "react";

const values = new Map<string, unknown>();
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((listener) => listener());

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

export const clearBoxState = () => {
    values.clear();
    notify();
};

/** `useState`, held under `key` when there is one. `initial` must keep its identity. */
export function useBoxState<T>(
    key: string | undefined,
    initial: T
): [T, (next: T | ((previous: T) => T)) => void] {
    const [local, setLocal] = useState<T>(initial);
    const read = () => (key !== undefined && values.has(key) ? (values.get(key) as T) : initial);
    const held = useSyncExternalStore(subscribe, read, read);

    const set = useCallback(
        (next: T | ((previous: T) => T)) => {
            if (key === undefined) {
                setLocal(next);
                return;
            }
            const previous = values.has(key) ? (values.get(key) as T) : initial;
            const value = next instanceof Function ? next(previous) : next;
            if (Object.is(value, previous)) return;
            values.set(key, value);
            notify();
        },
        [key, initial]
    );

    return [key === undefined ? local : held, set];
}
