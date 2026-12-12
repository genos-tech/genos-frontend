import { UserProps } from "../../../../types/admin";
import { TaskTableProps } from "../../../../types/tasks";
import { loadTaskDependenciesBatched } from "../../services/loadTaskDependencies";
import { loadProjectMilestones } from "../../sprint-milestone/services/loadProjectMilestones";
import type { Milestone } from "../../sprint-milestone/types";
import { isOpenBlockerStatus } from "../../utils/blockerStatus";
import { effectiveStatusOf, selectAncestorVerdicts } from "../../utils/closedByAncestor";
import { MilestoneProgress, NO_ROOT_TASK_ID, TaskGraph } from "../types";
import { milestoneOwnerOf } from "../utils/milestoneOwner";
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
 * Every task of each milestone, however deep, for its verdict: a task counts in one milestone,
 * the same one as in Workload (MIP-3154). Deleted rows stay in, so that what is under them reads
 * as deleted too (`selectAncestorVerdicts`). A status decided by something this list does not
 * hold (above the milestone, or a parent outside it) is written onto the row.
 */
export const tasksByMilestone = (
    allTasks: readonly TaskTableProps[],
    milestones: readonly TaskTableProps[]
): Map<number, TaskTableProps[]> => {
    const byId = new Map<string, TaskTableProps>();
    for (const t of allTasks) if (t.id != null) byId.set(String(t.id), t);
    const verdicts = selectAncestorVerdicts([...byId.values()]);
    const ownerOf = milestoneOwnerOf(byId);
    const out = new Map<number, TaskTableProps[]>(milestones.map((m) => [Number(m.id), []]));
    for (const t of byId.values()) {
        if (t.isMilestone === true) continue;
        const owner = ownerOf(t);
        const list = owner == null ? undefined : out.get(owner);
        if (!list) continue;
        const verdict = verdicts.get(String(t.id));
        list.push(
            verdict && Number(verdict.ancestor.id) !== owner
                ? { ...t, status: effectiveStatusOf(t, verdicts) as TaskTableProps["status"] }
                : t
        );
    }
    return out;
};

/**
 * Each link with its blocker's status as it reads, from the rows. A link read from the blocker's
 * side carries the BLOCKED task's status, one read from the other side the blocker's OWN status,
 * and one milestone's schedule has no row for a blocker that sits in another: without this a
 * closed one, or one under a deleted task, would still hold it.
 */
const withBlockerStatus = (
    edges: TaskGraph["dependencyEdges"],
    allTasks: readonly TaskTableProps[]
): TaskGraph["dependencyEdges"] => {
    const byId = new Map(allTasks.map((t) => [Number(t.id), t]));
    const verdicts = selectAncestorVerdicts(allTasks);
    return edges.map((e) => {
        const blocker = byId.get(e.blockerTaskId);
        return !blocker || (e.blockerStatus != null && !verdicts.has(String(e.blockerTaskId)))
            ? e
            : { ...e, blockerStatus: effectiveStatusOf(blocker, verdicts) };
    });
};

/** The open tasks of the open milestones: the ones whose links can hold a milestone up. */
const openTaskIds = (
    milestones: readonly TaskTableProps[],
    under: ReadonlyMap<number, TaskTableProps[]>
): number[] =>
    milestones.flatMap((m) => {
        if (!isOpenBlockerStatus(m.status)) return [];
        const tasks = under.get(Number(m.id)) ?? [];
        const verdicts = selectAncestorVerdicts(tasks);
        return tasks
            .filter((t) => isOpenBlockerStatus(effectiveStatusOf(t, verdicts)))
            .map((t) => Number(t.id));
    });

/**
 * Compose the data the milestone graph needs: every milestone of the project, the dependencies
 * between them (a milestone on one end and a task or another project's milestone on the other
 * draws that end as a ghost card, as in a task graph), and each milestone's progress.
 *
 * The tasks under the milestones come along for their verdicts (MIP-3136): the open ones join
 * the same batched dependency lookup.
 *
 * Nothing here needs a new endpoint: the project's rows are the ones the task graph loads, the
 * edges come from that lookup, and the counts from the milestone list.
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

    const under = tasksByMilestone(allTasks, rows);
    const lookupIds = [...ids, ...openTaskIds(rows, under)];

    const [batch, list] = await Promise.all([
        loadTaskDependenciesBatched(lookupIds, accessToken),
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
        milestoneWork: {
            tasksByMilestone: under,
            projectTasks: allTasks,
            dependencyEdges: withBlockerStatus(
                assembleDependencies(lookupIds, new Set(lookupIds), batch?.byTask).dependencyEdges,
                allTasks
            ),
        },
        dependenciesIncomplete: !batch || batch.failedIds.length > 0,
    };
};
