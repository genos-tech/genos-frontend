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
    carriesTooMuch,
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
    /** The project has a task at all, open or done: what the empty view says. */
    anyTask: boolean;
};

/**
 * The one milestone a task's points count in: the nearest one above it, else the one it (or a
 * task above it) names without hanging under its row. A task is never counted twice.
 */
const ownerOf = (
    task: TaskTableProps,
    byId: ReadonlyMap<string, TaskTableProps>,
    rowByMilestoneId: ReadonlyMap<number, number>
): number => {
    const seen = new Set<TaskTableProps>();
    let named: number | undefined;
    for (let at: TaskTableProps | undefined = task; at && !seen.has(at); ) {
        seen.add(at);
        if (at !== task && at.isMilestone === true) return Number(at.id);
        if (named == null && at.milestoneId != null) named = rowByMilestoneId.get(at.milestoneId);
        at = at.parentTaskId == null ? undefined : byId.get(String(at.parentTaskId));
    }
    return named ?? NO_MILESTONE;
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

    // Statuses once, over every row, exactly as the dashboard reads them: what is under a
    // deleted, rejected or closed task is that too, wherever its points would have counted.
    const byId = new Map<string, TaskTableProps>();
    for (const row of graph.milestoneWork?.projectTasks ?? [])
        if (row.id) byId.set(String(row.id), row);
    const rowByMilestoneId = new Map<number, number>();
    for (const row of byId.values())
        if (row.isMilestone === true && row.milestoneId != null)
            rowByMilestoneId.set(row.milestoneId, Number(row.id));
    const effective = deriveEffectiveTasks(byId);
    const tasksOf = new Map<number, EffectiveTask[]>();
    let anyTask = false;
    for (const row of effective) {
        if (row.isMilestone === true) continue;
        anyTask = true;
        const owner = ownerOf(row, byId, rowByMilestoneId);
        const list = tasksOf.get(owner);
        if (list) list.push(row);
        else tasksOf.set(owner, [row]);
    }
    const open = graph.tasks.filter(
        (t) => t.id != null && t.isMilestone === true && isOpenBlockerStatus(t.status)
    );

    for (const milestone of [...open, null]) {
        const id = milestone ? Number(milestone.id) : NO_MILESTONE;
        if (milestone) milestones += 1;
        const tasks = tasksOf.get(id) ?? [];
        for (const row of tasks) {
            if (isCapacityTask(row)) noEffort += row.effortLevel ? 0 : 1;
            else donePoints += effortPoints(row.effortLevel);
        }
        const capacity = buildCapacityMap(tasks, words.unassigned, now);
        if (capacity.size === 0) continue;

        const ownDue = milestone?.dueDate?.slice(0, 10) ?? null;
        const sprintEnd = milestone ? (sprintEndByTaskId.get(id)?.slice(0, 10) ?? null) : null;
        const due = ownDue ?? sprintEnd;
        const dueFrom = ownDue != null ? "due" : due != null ? "sprint" : null;
        if (milestone) {
            milestonesWithWork += 1;
            if (due == null) undated += 1;
        }
        const row = (milestone ?? {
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
                taskId: id,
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
                    carriesTooMuch(p.points, evenShare),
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
        anyTask,
    };
};
