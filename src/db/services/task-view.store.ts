/** Reading and writing the task-view cache: see `task-view.service.ts`. */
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
import { refusedTasks, taskViewStore } from "./task-view.service";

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

const writer = <K extends TaskViewPart>(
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

taskViewStore.writer = writer;
