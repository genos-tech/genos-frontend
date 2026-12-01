/**
 * Share one run of a loader between callers that ask for it at the same time (MIP-2718).
 *
 * At boot two independent effects each asked for the same four note lists a few tens of ms apart, so the
 * API answered each request twice. A call that arrives while a run with the same `key` is still in flight
 * gets that run's promise; once it settles the next call starts a new one, so a refresh after a write is
 * never served by a response that began before the write.
 *
 * Only for loads whose callers genuinely want "the same thing now" (boot). It is not a cache.
 */
const inFlight = new Map<string, Promise<unknown>>();

export const coalesceInFlight = <T>(key: string, run: () => Promise<T>): Promise<T> => {
    const existing = inFlight.get(key);
    if (existing) return existing as Promise<T>;
    const started = run().finally(() => {
        if (inFlight.get(key) === started) inFlight.delete(key);
    });
    inFlight.set(key, started);
    return started;
};

/** For tests: forget everything in flight. */
export const resetCoalesceInFlight = (): void => inFlight.clear();
