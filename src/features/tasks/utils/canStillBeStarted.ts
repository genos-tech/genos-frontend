import { TaskProps } from "../../../types/tasks";
import { isFinishedStatus } from "../meta/taskStatuses";

/** Whether `userId` reported this task or has it, and it is not finished. */
export const canStillBeStarted = (task: TaskProps, userId: string): boolean => {
    const status = task.status?.status;
    if (status && (isFinishedStatus(status) || status.toLowerCase() === "deleted")) return false;
    return [task.reporter, task.assignee].some((p) => !!p && String(p.userId) === String(userId));
};
