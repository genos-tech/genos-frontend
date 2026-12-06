import { invalidateCachedFullTask } from "../../../db/services/task-full.service";
import { UserProps } from "../../../types/admin";
import { TaskProps } from "../../../types/tasks";
import { patchTaskFields } from "../diagram/services/patchTaskFields";
import { loadSpecificTask } from "./loadSpecificTask";
import { emitTaskTouched } from "./taskEvents";
import { forgetInFlightTask } from "./taskLoadInFlight";

export type TaskLink = NonNullable<TaskProps["links"]>[number];

const shownFields = (task: TaskProps): string =>
    JSON.stringify([
        task.title,
        task.status?.status,
        task.customStatusId ?? null,
        task.assignee?.userId ?? null,
        task.priority?.priority ?? null,
        task.dueDate || null,
    ]);

/** Is `copy` out of date in what a preview and its table row show? */
export const differsFromStored = (copy: TaskProps, stored: TaskProps): boolean =>
    shownFields(copy) !== shownFields(stored);

/**
 * Stores links the app added by itself (a PR found for the task, a PR address in its
 * description). Nobody edited the task, so the preview's copy of it, which may be old, must
 * not be saved: only `links` is written, merged over what the server holds now (MIP-2907).
 *
 * @param merge - the links to store given the stored task, or null when nothing is missing.
 * @returns the stored task as read before the write, or null when it could not be read or
 *   written.
 */
export const saveMirroredTaskLinks = async (
    myself: UserProps,
    projectId: number,
    taskId: number,
    accessToken: string | null,
    merge: (stored: TaskProps) => TaskLink[] | null
): Promise<TaskProps | null> => {
    const [stored] = await loadSpecificTask(myself, projectId, taskId, accessToken, {
        forceRefresh: true,
    });
    if (!stored) return null;
    const links = merge(stored);
    if (!links) return stored;
    const res = await patchTaskFields(taskId, { links }, accessToken);
    if (!res.ok) return null;
    await invalidateCachedFullTask(taskId);
    forgetInFlightTask(taskId);
    emitTaskTouched(taskId, "update");
    return stored;
};
