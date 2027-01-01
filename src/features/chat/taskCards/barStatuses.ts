import {
    STATUS_BLOCKED,
    STATUS_CLOSED,
    STATUS_DELETED,
    STATUS_OPEN,
    STATUS_PENDING,
    STATUS_WIP,
} from "../../tasks/meta/taskStatuses";

/** Finished or gone: such work is never overdue. Rejected is MIP-2494's status. */
export const isDone = (status: string): boolean =>
    status === STATUS_CLOSED || status === STATUS_DELETED || status === "Rejected";

/** Lifecycle order, from the inline start: what is finished first, what is not begun last. */
export const BAR_STATUSES = [
    STATUS_CLOSED,
    STATUS_WIP,
    STATUS_BLOCKED,
    STATUS_PENDING,
    STATUS_OPEN,
] as const;

const barRank = (status: string): number => {
    const at = (BAR_STATUSES as readonly string[]).indexOf(status);
    return at < 0 ? BAR_STATUSES.length : at;
};

/** `items` in the order every status bar draws them: what is finished first, so a bar fills from
 *  its start (MIP-4174). A status with no place in the lifecycle stays at the end. */
export const inBarOrder = <T>(items: readonly T[], statusOf: (item: T) => string): T[] =>
    [...items].sort((a, b) => barRank(statusOf(a)) - barRank(statusOf(b)));
