/**
 * `meta.taskUrl` on an activity row (MIP-3579): where its task is, sent by the API for a row that
 * opens the task and not the project chat it is listed under. The row's click and its toast both
 * go there.
 */

import type { ActivityMessageProps } from "../../../types/chat";

const TASK_PATH = /^\/workspace\/tasks\/project\/\d+\/task\/\d+$/;

/** The task link of a row's `meta`, as the row's `taskUrl`. Only an in-app task path counts. */
export const taskUrlOf = (
    meta: Record<string, unknown> | null | undefined
): { taskUrl?: string } => {
    const url = meta?.taskUrl;
    return typeof url === "string" && TASK_PATH.test(url) ? { taskUrl: url } : {};
};

/** Where a row with a task link opens: the task, at the comment when the row is one. Null for a
 *  row without the link. */
export const activityTaskHref = (activity: ActivityMessageProps): string | null => {
    if (!activity.taskUrl) return null;
    return activity.taskCommentId
        ? `${activity.taskUrl}/comment/${activity.taskCommentId}`
        : activity.taskUrl;
};
