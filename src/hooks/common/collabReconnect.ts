import type { HocuspocusProvider } from "@hocuspocus/provider";

/**
 * Why the collab server refused a document it could not check (MIP-921).
 *
 * On open, genos-collab asks the api whether this user may have the
 * document. While the api swaps deployments that question gets a 502; collab
 * asks again for a few seconds and then refuses with this reason, where any
 * other refusal arrives as Hocuspocus' own `permission-denied`. The literal
 * is genos-collab's (`ACCESS_CHECK_UNAVAILABLE` in `access.js`): change them
 * together. An older collab never sends it, and then nothing here runs.
 */
export const ACCESS_CHECK_UNAVAILABLE = "access-check-unavailable";

/**
 * How long to wait before each reconnect after a refusal for that reason,
 * one entry per attempt. The wait before the first is 1 s, and it doubles;
 * after the last the editor stays in the state a refusal always left it in.
 */
export const RECONNECT_DELAYS_MS: readonly number[] = [1000, 2000, 4000, 8000, 16000];

/**
 * Each wait is stretched or shrunk by a random factor in [0.5, 1.5) (MIP-2734). The api answering 502 for
 * a few seconds while it swaps deployments is seen by every open editor of every user at once; waits of
 * exactly 1, 2, 4, 8 and 16 s sent them all back in lockstep, in waves.
 */
export function jittered(ms: number, random: () => number = Math.random): number {
    return Math.round(ms * (0.5 + random()));
}

/**
 * How long a reconnect has to be answered, counted from `connect()`. Collab
 * asks the api for up to 15 s in the worst case (a hung api) before it
 * answers a refusal, so this leaves some slack on top. An attempt nobody
 * answers (collab itself is restarting, or the device is offline: the
 * provider keeps retrying the socket for ever, and says nothing meanwhile)
 * counts as refused, so the attempts still run out.
 */
export const RECONNECT_ATTEMPT_TIMEOUT_MS = 20_000;

/**
 * How long between tries once the attempts above are used up (jittered like them), so an editor
 * left open comes back by itself (MIP-2799).
 */
export const SLOW_RETRY_DELAY_MS = 60_000;

/**
 * What happens after the last attempt. The slow tries must not use the editor's own provider: by
 * then the offline copy may be in its Y.Doc, and a sync would put the server's body beside it.
 * So `probe` asks on a throwaway connection, and `onRecovered` rebuilds the editor.
 */
export type SlowRetry = {
    /**
     * Try once, report through `done`, and return how to drop the attempt. `final` says the server
     * answered with a refusal that asking again will not change (access was removed): the slow
     * tries stop there, and `onRefused` runs (MIP-2837).
     */
    probe: (done: (ok: boolean, final?: boolean) => void) => () => void;
    onRecovered: () => void;
    onRefused: () => void;
};

export type CollabReconnect = {
    /** True after `cancel()`: this provider's callbacks have nothing left to do. */
    readonly cancelled: boolean;
    /**
     * True from a refusal that is being retried until the document has synced
     * or the retries run out. The editor must not seed its offline copy while
     * this holds: see `useCollaborativeBlockNote`.
     */
    readonly pending: boolean;
    /**
     * The provider reported `authenticationFailed`. Schedules a reconnect
     * when the reason is `ACCESS_CHECK_UNAVAILABLE` and attempts are left
     * (after the last one the slow tries start); `pending` is false otherwise.
     */
    refused(reason: string): void;
    /** The document synced: the retries are over, forget the attempts made. */
    settle(): void;
    /** The provider is going away (unmount, another document): no more attempts. */
    cancel(): void;
};

/**
 * Reconnects `provider` after a refusal with `ACCESS_CHECK_UNAVAILABLE`.
 *
 * `provider.connect()` alone does not do it. On a refusal the provider
 * detaches itself but leaves its websocket open, and Hocuspocus ignores a
 * second authentication for the same document on a socket it already
 * refused one on: `connect()` re-sends it, nothing answers, and after the
 * server's idle timeout (30 s) the socket closes with 4401, which the
 * provider takes as final and never retries. So the refused socket is
 * closed straight away (before that timeout can fire in the middle of a
 * wait) and `connect()` opens a new one when the wait is over.
 *
 * `onGiveUp` runs when the last attempt goes unanswered. (A last attempt that
 * is refused is reported through `authenticationFailed` like the first, and
 * the caller handles it there.)
 */
export function createCollabReconnect(
    // A function because the provider's own callbacks need this object, so
    // it is made first.
    getProvider: () => Pick<HocuspocusProvider, "connect" | "configuration">,
    onGiveUp: () => void,
    {
        delaysMs = RECONNECT_DELAYS_MS,
        attemptTimeoutMs = RECONNECT_ATTEMPT_TIMEOUT_MS,
        slow,
    }: { delaysMs?: readonly number[]; attemptTimeoutMs?: number; slow?: SlowRetry } = {}
): CollabReconnect {
    let attempts = 0;
    let pending = false;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    let dropProbe: (() => void) | undefined;

    const clearTimer = () => {
        if (timer !== undefined) clearTimeout(timer);
        timer = undefined;
        dropProbe?.();
        dropProbe = undefined;
    };

    const scheduleSlowTry = (retry: SlowRetry) => {
        const { probe, onRecovered, onRefused } = retry;
        timer = setTimeout(() => {
            let answered = false;
            const done = (ok: boolean, final = false) => {
                if (answered || cancelled) return;
                answered = true;
                clearTimer();
                if (ok) onRecovered();
                else if (final) onRefused();
                else scheduleSlowTry(retry);
            };
            timer = setTimeout(() => done(false), attemptTimeoutMs);
            dropProbe = probe(done);
        }, jittered(SLOW_RETRY_DELAY_MS));
    };

    // The socket is closed in every case, so that the provider's own
    // reconnect loop can't bring it back later and sync the server's body
    // on top of an offline copy seeded in the meantime.
    const retryOrGiveUp = () => {
        clearTimer();
        const exhausted = attempts >= delaysMs.length;
        // Before the socket closes, so its close event already finds the
        // wait in place.
        pending = !exhausted;
        getProvider().configuration.websocketProvider.disconnect();
        if (exhausted) {
            if (slow && !cancelled) scheduleSlowTry(slow);
            return false;
        }
        const delay = jittered(delaysMs[attempts++]);
        timer = setTimeout(() => {
            if (cancelled) return;
            getProvider()
                .connect()
                .catch(() => {
                    // A failed attempt surfaces as a refusal, a close event
                    // or the deadline below; there is nobody to tell here.
                });
            timer = setTimeout(() => {
                timer = undefined;
                if (cancelled) return;
                if (!retryOrGiveUp()) onGiveUp();
            }, attemptTimeoutMs);
        }, delay);
        return true;
    };

    return {
        get cancelled() {
            return cancelled;
        },
        get pending() {
            return pending;
        },
        refused(reason) {
            clearTimer();
            if (reason !== ACCESS_CHECK_UNAVAILABLE || cancelled) {
                pending = false;
                return;
            }
            retryOrGiveUp();
        },
        settle() {
            clearTimer();
            pending = false;
            attempts = 0;
        },
        cancel() {
            cancelled = true;
            clearTimer();
            pending = false;
        },
    };
}
