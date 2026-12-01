/**
 * When to download the section chunks in the background (MIP-2721).
 *
 * Every section (Chat, Tasks, Notes, Inbox, Genos) pulls the editor bundle (`vendor-editor`, about
 * 1.4 MB gzip, 4.4 MB to parse). The app used to import all five the moment the shell appeared, so
 * every session paid for the editor while its own boot requests were still running, even a session
 * that never opens a section with an editor, and on a phone the parse blocked the shell.
 *
 * Now the prewarm waits until the boot is over, is skipped when the person asked the browser to save
 * data or the connection is slow, and goes one section at a time. Opening a section still works
 * without it: React.lazy fetches the chunk on the first click, as before the prewarm existed.
 */

/** After the shell is up: long enough for the boot's own requests to be done. */
export const PREWARM_AFTER_MS = 4000;
/** Between two sections, so one idle slot never holds all of them. */
export const PREWARM_STEP_MS = 400;

interface ConnectionLike {
    saveData?: boolean;
    effectiveType?: string;
}

/** `false` when the person or the network says "do not fetch what I did not ask for". */
export const shouldPrewarm = (connection?: ConnectionLike | null): boolean => {
    if (!connection) return true;
    if (connection.saveData) return false;
    return !["slow-2g", "2g", "3g"].includes(connection.effectiveType ?? "");
};

interface Env {
    connection?: ConnectionLike | null;
    visible: () => boolean;
    setTimeout: (cb: () => void, ms: number) => number;
    clearTimeout: (h: number) => void;
    requestIdle: (cb: () => void) => number;
    cancelIdle: (h: number) => void;
    onVisible: (cb: () => void) => () => void;
}

const browserEnv = (): Env => {
    const w = window as unknown as {
        requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
        cancelIdleCallback?: (h: number) => void;
    };
    return {
        connection: (navigator as unknown as { connection?: ConnectionLike }).connection,
        visible: () => document.visibilityState === "visible",
        setTimeout: (cb, ms) => window.setTimeout(cb, ms),
        clearTimeout: (h) => window.clearTimeout(h),
        requestIdle: (cb) =>
            w.requestIdleCallback
                ? w.requestIdleCallback(cb, { timeout: 10_000 })
                : window.setTimeout(cb, 200),
        cancelIdle: (h) =>
            w.cancelIdleCallback ? w.cancelIdleCallback(h) : window.clearTimeout(h),
        onVisible: (cb) => {
            const on = () => document.visibilityState === "visible" && cb();
            document.addEventListener("visibilitychange", on);
            return () => document.removeEventListener("visibilitychange", on);
        },
    };
};

/**
 * Run `loaders` one after another once the boot is over. Returns the cancel function (call it on
 * unmount). Nothing runs when `shouldPrewarm` says no, or while the tab is hidden (a hidden tab
 * waits until it is shown).
 */
export const schedulePrewarm = (
    loaders: Array<() => unknown>,
    env: Env = browserEnv()
): (() => void) => {
    if (!shouldPrewarm(env.connection)) return () => {};
    let cancelled = false;
    let timer: number | null = null;
    let idle: number | null = null;
    let unsubscribe: (() => void) | null = null;
    let next = 0;

    const step = () => {
        if (cancelled || next >= loaders.length) return;
        idle = env.requestIdle(() => {
            idle = null;
            if (cancelled) return;
            try {
                void loaders[next++]();
            } catch {
                // A chunk that fails to load is fetched again on the click.
            }
            if (next < loaders.length) timer = env.setTimeout(step, PREWARM_STEP_MS);
        });
    };
    const start = () => {
        if (cancelled) return;
        if (!env.visible()) {
            unsubscribe = env.onVisible(() => {
                unsubscribe?.();
                unsubscribe = null;
                start();
            });
            return;
        }
        step();
    };
    timer = env.setTimeout(start, PREWARM_AFTER_MS);

    return () => {
        cancelled = true;
        if (timer !== null) env.clearTimeout(timer);
        if (idle !== null) env.cancelIdle(idle);
        unsubscribe?.();
    };
};
