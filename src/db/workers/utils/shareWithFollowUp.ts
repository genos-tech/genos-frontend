/**
 * Runs `run` one at a time. Calls that arrive while it runs share one follow-up with the newest
 * argument, so each call is answered by a run that began after it (MIP-3854).
 */
export const shareWithFollowUp = <T>(
    run: (arg: T) => Promise<void>
): ((arg: T) => Promise<void>) => {
    let running: Promise<void> | null = null;
    let queued: Promise<void> | null = null;
    let queuedArg: T;

    const call = (arg: T): Promise<void> => {
        if (!running) {
            running = run(arg).finally(() => {
                running = null;
            });
            return running;
        }
        queuedArg = arg;
        queued ??= running
            .catch(() => {})
            .then(() => {
                queued = null;
                return call(queuedArg);
            });
        return queued;
    };
    return call;
};
