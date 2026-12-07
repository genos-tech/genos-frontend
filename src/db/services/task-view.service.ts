/**
 * The "task view" cache (MIP-3000): what the task pane shows besides the task itself (which
 * `taskFull` holds), one record per task. Each part is written when its load answers.
 *
 * A record belongs to one person in one team and is read back only for them. A part older
 * than 24 hours is not read. A task the server refuses (403/404) is dropped and
 * takes no more writes until it loads again; a team switch and a sign-out clear the store.
 *
 * Nothing here throws: a cache that cannot be read or written is a miss.
 *
 * The app's first load carries only this file: what a refusal or a delete needs. Reading and
 * writing are in `task-view.store.ts`, which comes with the task pane's code and plugs itself
 * in here. Before that, an answer is simply not kept.
 */
import type { UserProps } from "../../types/admin";
import { initDB, STORES } from "../config";
import type { TaskViewPart, TaskViewParts } from "./task-view.store";

export const refusedTasks = new Set<number>();

type Writer = <K extends TaskViewPart>(
    owner: Pick<UserProps, "teamId" | "userId"> | undefined,
    taskId: number,
    part: K
) => (value: TaskViewParts[K]) => Promise<void>;

export const taskViewStore: { writer: Writer | null } = { writer: null };

/**
 * Call BEFORE the request, and give the answer to the function it returns. Taking it first is
 * what lets a team switch or a sign-out during the request throw the answer away.
 */
export const taskViewWriter: Writer = (owner, taskId, part) =>
    taskViewStore.writer?.(owner, taskId, part) ?? (async () => {});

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
