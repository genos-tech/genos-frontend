// The one milestone a task counts in, read by the project's Workload and Runway (MIP-3137,
// MIP-3154), so the two never put a task in different places or in two. Pure.

import type { TaskTableProps } from "../../../../types/tasks";

/**
 * `(task) -> backing row id` over a project's rows: the nearest milestone above the task, else
 * the one it (or a task above it) names without hanging under its row. Undefined for a task in
 * no milestone. A task is never counted twice.
 */
export const milestoneOwnerOf = (
    byId: ReadonlyMap<string, TaskTableProps>
): ((task: TaskTableProps) => number | undefined) => {
    const rowByMilestoneId = new Map<number, number>();
    for (const row of byId.values())
        if (row.isMilestone === true && row.milestoneId != null)
            rowByMilestoneId.set(row.milestoneId, Number(row.id));

    return (task) => {
        const seen = new Set<TaskTableProps>();
        let named: number | undefined;
        for (let at: TaskTableProps | undefined = task; at && !seen.has(at); ) {
            seen.add(at);
            if (at !== task && at.isMilestone === true) return Number(at.id);
            if (named == null && at.milestoneId != null)
                named = rowByMilestoneId.get(at.milestoneId);
            at = at.parentTaskId == null ? undefined : byId.get(String(at.parentTaskId));
        }
        return named;
    };
};
