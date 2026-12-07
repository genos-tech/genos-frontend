/**
 * What the task pane knows and the browser's observers cannot see (MIP-3000):
 * when the clicked task is on screen, and whether it came from the local copy.
 * The recorder listens; with no recorder running these calls do nothing.
 */

/**
 * - `hit`     the task was drawn from its IndexedDB record.
 * - `partial` there was a record, but it was older than the task's table row,
 *             so the server was asked before anything was drawn.
 * - `miss`    there was no record.
 */
export type TaskCacheState = "hit" | "partial" | "miss";

export type PerfMark =
    | { type: "drawn"; taskId: number; at: number }
    | { type: "cache"; taskId: number; at: number; state: TaskCacheState };

let listener: ((mark: PerfMark) => void) | null = null;

/** Returns the function that stops listening. */
export const listenToPerfMarks = (next: (mark: PerfMark) => void): (() => void) => {
    listener = next;
    return () => {
        if (listener === next) listener = null;
    };
};

const send = (mark: PerfMark): void => {
    try {
        listener?.(mark);
    } catch {
        // Telemetry must not break the app.
    }
};

export const markTaskDrawn = (taskId: number): void =>
    send({ type: "drawn", taskId, at: performance.now() });

export const markTaskCache = (taskId: number, state: TaskCacheState): void =>
    send({ type: "cache", taskId, at: performance.now(), state });
