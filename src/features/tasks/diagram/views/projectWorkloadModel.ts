// The Workload view one level up (MIP-3137, drawings in MIP-3135): who carries how much of a
// project, milestone by milestone. A person's row is their share of one milestone, in the same
// effort points as the dashboard's "Team Capacity" (its own functions, run once per milestone).
// The due window is the MILESTONE's date, not each task's. Pure.

import type { TaskTableProps } from "../../../../types/tasks";
import { buildCapacityMap, isCapacityTask } from "../../components/dashboard/taskHomeHelpers";
import { isOpenBlockerStatus } from "../../utils/blockerStatus";
import { deriveEffectiveTasks, type EffectiveTask } from "../../utils/effectiveTasks";
import { computeTaskWeight, dueBucket, effortPoints } from "../../utils/taskWeight";
import type { TaskGraph } from "../types";
import {
    byLoad,
    TOO_MUCH,
    UNASSIGNED,
    type Workload,
    type WorkloadPerson,
    type WorkloadTask,
} from "./workloadModel";

/** The row id of the tasks that are in no milestone. */
export const NO_MILESTONE = 0;

/** A block of the board stops growing here: one milestone can hold a hundred points. */
export const MAX_BLOCK_POINTS = 32;

export type ProjectWorkload = Workload & {
    /** Open milestones of the project, and how many of those with open work have no date. */
    milestones: number;
    milestonesWithWork: number;
    undated: number;
    /** The largest share of one person in one milestone: the longest bar of a row. */
    maxShare: number;
};

type Group = {
    id: number;
    milestone: TaskTableProps | null;
    tasks: TaskTableProps[];
};

const groupsOf = (graph: TaskGraph): Group[] => {
    const under = graph.milestoneWork?.tasksByMilestone;
    const milestones = graph.tasks.filter((t) => t.id != null && t.isMilestone === true);
    // A task can name its milestone without hanging under the milestone's row.
    const byMilestoneId = new Map(
        milestones.flatMap((m) =>
            m.milestoneId == null ? [] : [[m.milestoneId, Number(m.id)] as const]
        )
    );
    const named = new Map<number, TaskTableProps[]>();
    const loose: TaskTableProps[] = [];
    for (const task of graph.milestoneWork?.otherTasks ?? []) {
        const owner = task.milestoneId == null ? undefined : byMilestoneId.get(task.milestoneId);
        if (owner == null) loose.push(task);
        else named.set(owner, [...(named.get(owner) ?? []), task]);
    }
    return [
        ...milestones
            .filter((m) => isOpenBlockerStatus(m.status))
            .map((m) => ({
                id: Number(m.id),
                milestone: m,
                tasks: [...(under?.get(Number(m.id)) ?? []), ...(named.get(Number(m.id)) ?? [])],
            })),
        { id: NO_MILESTONE, milestone: null, tasks: loose },
    ];
};

export const buildProjectWorkload = (
    graph: TaskGraph,
    words: { unassigned: string; noMilestone: string },
    sprintEndByTaskId: ReadonlyMap<number, string>,
    now: Date = new Date()
): ProjectWorkload => {
    const people = new Map<string, Omit<WorkloadPerson, "tooMuch">>();
    let donePoints = 0;
    let noEffort = 0;
    let milestones = 0;
    let milestonesWithWork = 0;
    let undated = 0;
    let maxShare = 0;

    for (const group of groupsOf(graph)) {
        const { milestone } = group;
        if (milestone) milestones += 1;
        const byId = new Map<string, TaskTableProps>();
        // The milestone's row too: what is under a rejected task reads as rejected.
        for (const row of milestone ? [milestone, ...group.tasks] : group.tasks)
            if (row.id) byId.set(String(row.id), row);
        const effective = deriveEffectiveTasks(byId);
        for (const row of effective) {
            if (isCapacityTask(row)) noEffort += row.effortLevel ? 0 : 1;
            else if (row.isMilestone !== true) donePoints += effortPoints(row.effortLevel);
        }
        const capacity = buildCapacityMap(effective, words.unassigned, now);
        if (capacity.size === 0) continue;

        const ownDue = milestone?.dueDate?.slice(0, 10) ?? null;
        const sprintEnd = milestone
            ? (sprintEndByTaskId.get(group.id)?.slice(0, 10) ?? null)
            : null;
        const due = ownDue ?? sprintEnd;
        const dueFrom = ownDue != null ? "due" : due != null ? "sprint" : null;
        if (milestone) {
            milestonesWithWork += 1;
            if (due == null) undated += 1;
        }
        const row = (effective.find((r) => r.isMilestone === true) ?? {
            id: String(NO_MILESTONE),
            title: words.noMilestone,
        }) as EffectiveTask;
        const weight = milestone ? computeTaskWeight(milestone, now) : 0;
        const bucket = dueBucket(due, now);

        for (const entry of capacity.values()) {
            const person = people.get(entry.id) ?? {
                id: entry.id,
                name: entry.id === UNASSIGNED ? words.unassigned : entry.name,
                points: 0,
                count: 0,
                buckets: { overdue: 0, today: 0, week: 0, later: 0, none: 0 },
                tasks: [] as WorkloadTask[],
            };
            person.points += entry.total;
            person.count += entry.count;
            person.buckets[bucket] += entry.total;
            person.tasks.push({
                taskId: group.id,
                row,
                weight,
                points: entry.total,
                bucket,
                share: { count: entry.count, due, dueFrom },
            });
            maxShare = Math.max(maxShare, entry.total);
            people.set(entry.id, person);
        }
    }

    const entries = [...people.values()];
    const owned = entries.filter((p) => p.id !== UNASSIGNED);
    const openPoints = entries.reduce((sum, p) => sum + p.points, 0);
    const evenShare =
        owned.length > 0 ? owned.reduce((sum, p) => sum + p.points, 0) / owned.length : null;

    return {
        people: entries
            .map((p) => ({
                ...p,
                // Highest Weight first; "No milestone" has none, so it is last.
                tasks: p.tasks.sort(
                    (a, b) => b.weight - a.weight || b.points - a.points || a.taskId - b.taskId
                ),
                tooMuch:
                    p.id !== UNASSIGNED &&
                    owned.length > 1 &&
                    evenShare != null &&
                    p.points >= TOO_MUCH * evenShare,
            }))
            .sort(byLoad),
        persons: owned.length,
        openPoints,
        allPoints: openPoints + donePoints,
        evenShare,
        maxPoints: entries.reduce((max, p) => Math.max(max, p.points), 0),
        taskCount: entries.reduce((sum, p) => sum + p.count, 0),
        noEffort,
        noDue: 0,
        milestones,
        milestonesWithWork,
        undated,
        maxShare,
    };
};
