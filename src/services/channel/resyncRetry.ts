// A reconnect `resync` the server could not serve (the API is slow or failing) is asked again
// later (MIP-2888). It is the only replay of what was missed while disconnected, and the server
// no longer falls back to fetching every chat.

/** Waits before each new attempt; each one is spread over 0.5x to 1.5x so tabs do not line up. */
export const RESYNC_RETRY_DELAYS_MS = [5_000, 15_000, 30_000, 60_000, 120_000];

// Not `TIMEOUT` (no ack in time): the server may still be replaying many chats, and a second
// request would start the same replay beside it.
const isRetryable = (error: unknown): boolean =>
    (error as { code?: unknown } | null)?.code === "BACKEND_ERROR";

/**
 * Schedules `run` again after `error`, until it succeeds, fails for another reason or the
 * delays run out. `onSuccess` runs after a retry that worked. Returns a cancel function.
 */
export const retryResync = (
    error: unknown,
    run: () => Promise<unknown>,
    onSuccess: () => void
): (() => void) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    const schedule = (failure: unknown, attempt: number): void => {
        const delay = RESYNC_RETRY_DELAYS_MS[attempt];
        if (cancelled || delay === undefined || !isRetryable(failure)) return;
        timer = setTimeout(
            () => {
                run().then(
                    () => {
                        if (!cancelled) onSuccess();
                    },
                    (next: unknown) => schedule(next, attempt + 1)
                );
            },
            delay * (0.5 + Math.random())
        );
    };
    schedule(error, 0);

    return () => {
        cancelled = true;
        clearTimeout(timer);
    };
};
