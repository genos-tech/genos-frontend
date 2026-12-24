/**
 * Whether this page may use the local cache (IndexedDB). A sign-out closes it: a load that answers
 * after the wipe must not put the person's rows back (MIP-3664). A sign-in in this tab opens it
 * again. State only, so the database, the worker pool and the sign-out can all reach it.
 */
let closed = false;
const closeListeners = new Set<() => void>();

export const isLocalCacheClosed = (): boolean => closed;

export const closeLocalCache = (): void => {
    closed = true;
    closeListeners.forEach((listener) => listener());
};

export const reopenLocalCache = (): void => {
    closed = false;
};

export const localCacheClosedError = (): Error =>
    new Error("Signed out: the local cache is closed.");

export const onLocalCacheClosed = (listener: () => void): void => {
    closeListeners.add(listener);
};
