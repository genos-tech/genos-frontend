import { TagListProps, TaskRepeatRowProps } from "../../../../types/tasks";

/**
 * What a task surface needs to draw a task. Structural on purpose: the table
 * row (`TaskTableProps`), the dashboard's effective-status task and the other
 * shapes all satisfy it, so callers pass what they already hold.
 */
export type TaskCardTask = {
    id?: string | number | null;
    taskId?: string | number | null;
    displayId?: string | null;
    title: string | null;
    status: string | null;
    /** With the project, the status reads as that project calls it (MIP-2493). */
    projectId?: number | null;
    customStatusId?: number | null;
    priority?: string | null;
    assigneeId?: string | null;
    assigneeName?: string | null;
    dueDate?: string | null;
    tags?: TagListProps[] | null;
    isMilestone?: boolean | null;
    /** AI sessions on it in the last minutes (MIP-3284); a hint, read by the chip. */
    agentsRecentlyOnIt?: unknown;
    /** Its repeat (MIP-4106), for the small mark. */
    repeat?: TaskRepeatRowProps | null;
};
