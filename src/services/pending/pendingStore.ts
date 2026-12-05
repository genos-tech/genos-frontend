/**
 * Waits that have no control to spin (MIP-2775): a team switch, the first download of a lazy
 * modal, a menu item that fetches before it opens. The router keeps the old screen up during
 * all of them, so without this nothing on screen changes. `TopProgressBar` is the only
 * subscriber.
 *
 * The 150 ms "do not flash for fast actions" delay is the bar's (CSS), not this store's: the
 * store only knows whether anything is pending.
 */

/** No entry holds the bar longer than this, whatever happens to its promise. */
export const PENDING_FAILSAFE_MS = 10_000;

let count = 0;
const listeners = new Set<() => void>();
const failsafes = new Set<ReturnType<typeof setTimeout>>();

const emit = () => listeners.forEach((listener) => listener());

export const subscribePending = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

export const isPending = (): boolean => count > 0;

/** Marks one wait as started; call the returned function when it ends (safe to call twice). */
export const beginPending = (): (() => void) => {
    let done = false;
    const end = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        failsafes.delete(timer);
        count -= 1;
        if (count === 0) emit();
    };
    const timer = setTimeout(end, PENDING_FAILSAFE_MS);
    failsafes.add(timer);
    count += 1;
    if (count === 1) emit();
    return end;
};

/** Shows the top bar while `promise` is unsettled. Returns the same result or rejection. */
export const trackPending = <T>(promise: Promise<T>): Promise<T> => {
    const end = beginPending();
    return promise.finally(end);
};

export const resetPendingForTests = (): void => {
    failsafes.forEach(clearTimeout);
    failsafes.clear();
    count = 0;
    listeners.clear();
};
