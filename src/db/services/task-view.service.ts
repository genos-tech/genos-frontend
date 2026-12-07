/**
 * The "task view" cache (MIP-3000): what the task pane shows besides the task itself (which
 * `taskFull` holds), one record per task. Each part is written when its load answers.
 *
 * A record belongs to one person in one team and is read back only for them. A part older
 * than `TASK_VIEW_MAX_AGE_MS` is not read. A task the server refuses (403/404) is dropped and
 * takes no more writes until it loads again; a team switch and a sign-out clear the store.
 *
 * Nothing here throws: a cache that cannot be read or written is a miss.
 */
import type { UserProps } from "../../types/admin";
import type { TaskNoteProps } from "../../types/notes";
import type {
    TaskActivityProps,
    TaskCommentProps,
    TaskDeliveryProps,
    TaskDependencies,
    TaskProps,
} from "../../types/tasks";
import { INDEX_NAMES, initDB, MAX_CACHED_TASK_VIEWS, STORES } from "../config";
import { currentTaskViewSession } from "../utils/taskViewSession";

export const TASK_VIEW_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export interface TaskViewParts {
    comments: TaskCommentProps[];
    activities: TaskActivityProps[];
    /** The first sub-task answer: the active statuses, with the counts of all of them. */
    childTasks: TaskProps[] | { tasks: TaskProps[]; statusCounts: Record<string, number> };
    dependencies: TaskDependencies;
    deliveries: TaskDeliveryProps[];
    notes: TaskNoteProps[];
}

export type TaskViewPart = keyof TaskViewParts;

type Owner = Pick<UserProps, "teamId" | "userId">;

interface TaskViewRow {
    id: number;
    owner: string;
    /** The last write, for eviction. */
    savedAt: number;
    parts: { [K in TaskViewPart]?: { value: TaskViewParts[K]; savedAt: number } };
}

const refusedTasks = new Set<number>();

const ownerKey = (owner: Owner | undefined): string | null =>
    owner?.teamId && owner.userId ? `${owner.teamId}:${owner.userId}` : null;

// A sign-out empties the stored team before it wipes, and every tab shares that value: an
// answer for a team that is no longer the signed-in one is not kept.
const stillSignedInTo = (teamId: string): boolean => {
    try {
        return localStorage.getItem("teamId") === teamId;
    } catch {
        return false;
    }
};

/**
 * Call BEFORE the request, and give the answer to the function it returns. Taking it first is
 * what lets a team switch or a sign-out during the request throw the answer away.
 */
export const taskViewWriter = <K extends TaskViewPart>(
    owner: Owner | undefined,
    taskId: number,
    part: K
): ((value: TaskViewParts[K]) => Promise<void>) => {
    const session = currentTaskViewSession();
    const key = ownerKey(owner);
    // A part is as old as its request: of two overlapping loads the later one wins.
    const askedAt = Date.now();
    return async (value) => {
        if (!key || !Number.isInteger(taskId) || taskId <= 0) return;
        try {
            const db = await initDB();
            if (session !== currentTaskViewSession() || refusedTasks.has(taskId)) return;
            if (!stillSignedInTo(owner!.teamId!)) return;
            const tx = db.transaction(STORES.TASK_VIEW, "readwrite");
            const store = tx.objectStore(STORES.TASK_VIEW);
            const found: TaskViewRow | undefined = await store.get(taskId);
            const parts = found?.owner === key ? found.parts : {};
            if ((parts[part]?.savedAt ?? 0) > askedAt) return;
            await store.put({
                id: taskId,
                owner: key,
                savedAt: Date.now(),
                parts: { ...parts, [part]: { value, savedAt: askedAt } },
            } satisfies TaskViewRow);
            let overflow = (await store.count()) - MAX_CACHED_TASK_VIEWS;
            if (overflow > 0) {
                let cursor = await store.index(INDEX_NAMES.TASK_VIEW_LRU).openCursor();
                while (cursor && overflow > 0) {
                    await cursor.delete();
                    overflow -= 1;
                    cursor = await cursor.continue();
                }
            }
            await tx.done;
        } catch (error) {
            console.error("Task view cache write failed:", error);
        }
    };
};

/** The parts still young enough to draw, or null when there is nothing to draw (a miss). */
export const readTaskView = async (
    owner: Owner | undefined,
    taskId: number
): Promise<Partial<TaskViewParts> | null> => {
    const key = ownerKey(owner);
    if (!key || refusedTasks.has(taskId)) return null;
    try {
        const db = await initDB();
        const row: TaskViewRow | undefined = await db.get(STORES.TASK_VIEW, taskId);
        if (!row || row.owner !== key) return null;
        const oldest = Date.now() - TASK_VIEW_MAX_AGE_MS;
        const young = Object.entries(row.parts)
            .filter(([, part]) => part.savedAt >= oldest)
            .map(([name, part]) => [name, part.value]);
        return young.length ? (Object.fromEntries(young) as Partial<TaskViewParts>) : null;
    } catch (error) {
        console.error("Task view cache read failed:", error);
        return null;
    }
};

/** Forget what is cached for a task (it was deleted here). */
export const dropTaskView = async (taskId: number): Promise<void> => {
    try {
        const db = await initDB();
        await db.delete(STORES.TASK_VIEW, taskId);
    } catch (error) {
        console.error("Task view cache purge failed:", error);
    }
};

/** The server refused the task (403/404): drop it, and take no writes until it loads again. */
export const purgeTaskView = (taskId: number): Promise<void> => {
    refusedTasks.add(taskId);
    return dropTaskView(taskId);
};

/** The task loaded again: it may be cached again. */
export const allowTaskView = (taskId: number): void => {
    refusedTasks.delete(taskId);
};
