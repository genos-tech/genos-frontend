import { UserProps } from "../../../../types/admin";
import { TaskTableProps } from "../../../../types/tasks";
import { loadTaskDependenciesBatched } from "../../services/loadTaskDependencies";
import { loadProjectMilestones } from "../../sprint-milestone/services/loadProjectMilestones";
import type { Milestone } from "../../sprint-milestone/types";
import { MilestoneProgress, NO_ROOT_TASK_ID, TaskGraph } from "../types";
import { assembleDependencies, loadAllProjectTasks } from "./loadTaskGraph";

/**
 * The milestones of a project as graph rows (MIP-3035): each milestone's backing task row, with no
 * parent (the graph draws milestones and their dependencies, never a hierarchy), without the ones
 * that were deleted.
 */
export const milestoneRowsOf = (allTasks: readonly TaskTableProps[]): TaskTableProps[] =>
    allTasks
        .filter((t) => t.id != null && t.isMilestone === true && t.status !== "Deleted")
        .map((t) => ({ ...t, parentTaskId: null }));

/**
 * Each milestone's progress as the server counts it (the number the milestone list shows: Rejected
 * and Deleted tasks left out), by the milestone's backing task id.
 */
export const progressByBackingTask = (
    milestones: readonly Pick<Milestone, "taskId" | "tasksTotal" | "tasksClosed">[]
): Map<number, MilestoneProgress> => {
    const out = new Map<number, MilestoneProgress>();
    for (const m of milestones) {
        if (m.taskId == null) continue;
        out.set(Number(m.taskId), { total: m.tasksTotal ?? 0, closed: m.tasksClosed ?? 0 });
    }
    return out;
};

/**
 * Compose the data the milestone graph needs: every milestone of the project, the dependencies
 * between them (a milestone on one end and a task or another project's milestone on the other
 * draws that end as a ghost card, as in a task graph), and each milestone's progress.
 *
 * Nothing here needs a new endpoint: the project's rows are the ones the task graph loads, the
 * edges come from the same batched dependency lookup, and the counts from the milestone list.
 */
export const loadMilestoneGraph = async (
    myself: UserProps,
    projectId: number,
    accessToken: string | null
): Promise<TaskGraph | null> => {
    const allTasks = await loadAllProjectTasks(myself, projectId, accessToken);
    if (!allTasks) return null;

    const rows = milestoneRowsOf(allTasks);
    const ids = rows.map((t) => Number(t.id));
    const drawnIds = new Set(ids);

    const [batch, list] = await Promise.all([
        loadTaskDependenciesBatched(ids, accessToken),
        loadProjectMilestones(projectId, accessToken),
    ]);
    const { dependencyEdges, externalTasks } = assembleDependencies(ids, drawnIds, batch?.byTask);

    return {
        kind: "milestones",
        rootTaskId: NO_ROOT_TASK_ID,
        tasks: rows,
        externalTasks,
        dependencyEdges,
        milestoneProgress: progressByBackingTask(list?.milestones ?? []),
        dependenciesIncomplete: !batch || batch.failedIds.length > 0,
    };
};
