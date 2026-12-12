// What the Workload view draws (MIP-3133, plan MIP-2961): who carries how much of the open work,
// in the task dashboard's effort points and due windows, each person's tasks ordered by Task
// Weight. The per-person numbers come from the functions "Team Capacity" uses, so the two cannot
// disagree for the same tasks. Pure: reads the loaded graph's rows, draws and saves nothing.

import { compareText } from "../../../../i18n/collate";
import type { TaskTableProps } from "../../../../types/tasks";
import { calendarDaysUntil } from "../../../../utils/calendarDate";
import { buildCapacityMap, isCapacityTask } from "../../components/dashboard/taskHomeHelpers";
import { deriveEffectiveTasks, type EffectiveTask } from "../../utils/effectiveTasks";
import {
    computeTaskWeight,
    dueBucket,
    effortPoints,
    type DueBucket,
} from "../../utils/taskWeight";

/** A person at or over this many even shares carries too much, */
const TOO_MUCH = 1.5;
/** when that is also this many points more: one Moderate task. Two small tasks are no overload. */
const TOO_MUCH_POINTS = 3;

export const carriesTooMuch = (points: number, evenShare: number): boolean =>
    points >= TOO_MUCH * evenShare && points - evenShare >= TOO_MUCH_POINTS;

/** The id `buildCapacityMap` gives the tasks nobody has. */
export const UNASSIGNED = "__unassigned__";

export type WorkloadTask = {
    /** A project's rows: the milestone's backing task, or `NO_MILESTONE`. */
    taskId: number;
    row: EffectiveTask;
    weight: number;
    points: number;
    bucket: DueBucket;
    /** A project's rows only (MIP-3137): the row is one person's share of a milestone. */
    share?: { count: number; due: string | null; dueFrom: "due" | "sprint" | null };
};

export type WorkloadPerson = {
    /** `UNASSIGNED` for the tasks nobody has. */
    id: string;
    name: string;
    points: number;
    count: number;
    buckets: Record<DueBucket, number>;
    /** Highest Task Weight first. */
    tasks: WorkloadTask[];
    tooMuch: boolean;
};

export type Workload = {
    /** Most points first; the tasks nobody has, last. */
    people: WorkloadPerson[];
    /** How many of `people` are persons. */
    persons: number;
    /** Points of the open tasks, and of open and done ones together. */
    openPoints: number;
    allPoints: number;
    /** Points an assignee would have if the assigned work were split evenly. Null with nobody. */
    evenShare: number | null;
    /** The longest bar. */
    maxPoints: number;
    taskCount: number;
    /** Open tasks without an effort level (they count 1 point), and without a due date. */
    noEffort: number;
    noDue: number;
};

const rank = (id: string): number => (id === UNASSIGNED ? 1 : 0);

/** Most points first; the tasks nobody has, last. */
export const byLoad = (
    a: Pick<WorkloadPerson, "id" | "name" | "points">,
    b: Pick<WorkloadPerson, "id" | "name" | "points">
): number => rank(a.id) - rank(b.id) || b.points - a.points || compareText(a.name, b.name);

export const buildWorkload = (
    rows: readonly TaskTableProps[],
    unassignedLabel: string,
    now: Date = new Date()
): Workload => {
    const byId = new Map<string, TaskTableProps>();
    for (const row of rows) if (row.id) byId.set(String(row.id), row);
    const effective = deriveEffectiveTasks(byId);
    const capacity = buildCapacityMap(effective, unassignedLabel, now);

    const tasksOf = new Map<string, WorkloadTask[]>();
    let donePoints = 0;
    let noEffort = 0;
    let noDue = 0;
    for (const row of effective) {
        if (!isCapacityTask(row)) {
            if (row.isMilestone !== true) donePoints += effortPoints(row.effortLevel);
            continue;
        }
        if (!row.effortLevel) noEffort += 1;
        if (!row.dueDate) noDue += 1;
        const id = row.assigneeId || UNASSIGNED;
        let list = tasksOf.get(id);
        if (!list) tasksOf.set(id, (list = []));
        list.push({
            taskId: Number(row.id),
            row,
            weight: computeTaskWeight(row, now),
            points: effortPoints(row.effortLevel),
            bucket: dueBucket(row.dueDate, now),
        });
    }

    const entries = [...capacity.values()];
    const owned = entries.filter((e) => e.id !== UNASSIGNED);
    const ownedPoints = owned.reduce((sum, e) => sum + e.total, 0);
    const openPoints = entries.reduce((sum, e) => sum + e.total, 0);
    const evenShare = owned.length > 0 ? ownedPoints / owned.length : null;

    const daysLeft = (task: WorkloadTask): number =>
        (task.row.dueDate ? calendarDaysUntil(task.row.dueDate, now) : null) ??
        Number.MAX_SAFE_INTEGER;
    const people = entries
        .map((e) => ({
            id: e.id,
            name: e.id === UNASSIGNED ? unassignedLabel : e.name,
            points: e.total,
            count: e.count,
            buckets: e.buckets,
            tasks: (tasksOf.get(e.id) ?? []).sort(
                (a, b) =>
                    b.weight - a.weight ||
                    // Then the sooner due date; no due date after every date.
                    daysLeft(a) - daysLeft(b) ||
                    b.points - a.points ||
                    a.taskId - b.taskId
            ),
            tooMuch:
                e.id !== UNASSIGNED &&
                owned.length > 1 &&
                evenShare != null &&
                carriesTooMuch(e.total, evenShare),
        }))
        .sort(byLoad);

    return {
        people,
        persons: owned.length,
        openPoints,
        allPoints: openPoints + donePoints,
        evenShare,
        maxPoints: entries.reduce((max, e) => Math.max(max, e.total), 0),
        taskCount: entries.reduce((sum, e) => sum + e.count, 0),
        noEffort,
        noDue,
    };
};

/** A person's closed tasks, listed under their open ones while closed tasks are shown
 *  (MIP-3150). They count for nothing: no points, no share, no flag. */
export type DoneByPerson = ReadonlyMap<string, TaskTableProps[]>;

export const doneByPerson = (finished: readonly TaskTableProps[]): DoneByPerson => {
    const out = new Map<string, TaskTableProps[]>();
    for (const row of finished) {
        const id = row.assigneeId || UNASSIGNED;
        const list = out.get(id);
        if (list) list.push(row);
        else out.set(id, [row]);
    }
    for (const list of out.values())
        list.sort((a, b) => compareText(a.displayId ?? "", b.displayId ?? ""));
    return out;
};

/** The people to draw: those with open work, then those who only have closed tasks. The tasks
 *  nobody has stay last. */
export const withDonePeople = (
    people: readonly WorkloadPerson[],
    done: DoneByPerson,
    unassignedLabel: string
): WorkloadPerson[] => {
    const listed = new Set(people.map((p) => p.id));
    const extra: WorkloadPerson[] = [...done]
        .filter(([id]) => !listed.has(id))
        .map(([id, rows]) => ({
            id,
            name: id === UNASSIGNED ? unassignedLabel : (rows[0].assigneeName ?? unassignedLabel),
            points: 0,
            count: 0,
            buckets: { overdue: 0, today: 0, week: 0, later: 0, none: 0 },
            tasks: [],
            tooMuch: false,
        }))
        .sort((a, b) => compareText(a.name, b.name));
    const rank = (p: WorkloadPerson) => (p.id === UNASSIGNED ? 1 : 0);
    return [...people, ...extra].sort((a, b) => rank(a) - rank(b));
};
