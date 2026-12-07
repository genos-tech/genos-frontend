import type { TaskCacheState } from "../../../services/perf/perfMarks";
import { TaskProps } from "../../../types/tasks";

// The `loadSpecificTask` answers that came out of IndexedDB without asking the server.
// Its own module so `revalidateCachedTask` works the same where a test mocks the loader.
export const servedFromCache = new WeakSet<TaskProps[]>();

// The answers that did ask the server although IndexedDB held a copy, because the copy was older
// than the task's row. Read by the timing recorder only (MIP-3000).
export const refetchedOverStaleCopy = new WeakSet<TaskProps[]>();

/** What the local copy did for a `loadSpecificTask` answer, as the recorder says it. */
export const taskCacheStateOf = (answer: TaskProps[]): TaskCacheState => {
    if (servedFromCache.has(answer)) return "hit";
    return refetchedOverStaleCopy.has(answer) ? "partial" : "miss";
};
