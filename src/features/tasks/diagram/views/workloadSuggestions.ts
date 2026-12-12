// What would free an over-full Workload tile (MIP-3117): move a task's due date by one working
// day, or give it to the person with the most room. Each is tried on a copy and the grid built
// again, so a suggestion never makes another tile over-full. Pure: nothing is saved.

import { compareText } from "../../../../i18n/collate";
import { nextWorkingDay } from "../../../today/todayActions";
import type { TaskAssignee, TaskGraph } from "../types";
import {
    computeSchedule,
    NO_ASSIGNEE,
    workloadSpread,
    type Schedule,
    type ScheduledTask,
} from "../utils/computeSchedule";
import {
    buildWorkloadGrid,
    workloadTone,
    type WorkloadColumn,
    type WorkloadGrid,
} from "./workloadGrid";

export type WorkloadSuggestion =
    | { kind: "later"; taskId: number; dueDate: string; fromDueDate: string }
    | { kind: "reassign"; taskId: number; to: TaskAssignee; fromAssigneeId: string };

export const MAX_SUGGESTIONS = 2;
/** The tile's largest tasks looked at: bounds the work on a tile with very many. */
export const MAX_TASKS_TRIED = 6;
const PEOPLE_TRIED = 2;

export const isOverFull = (amount: number, capacity: number): boolean => {
    const tone = workloadTone(amount, capacity);
    return tone === "warning" || tone === "danger";
};

// One decimal, as the tiles are written and coloured.
const written = (amount: number) => Math.round(amount * 10) / 10;
const overload = (amount: number, capacity: number) => Math.max(0, written(amount) - capacity);

type Picked = { personId: string; columnKey: string };
type Scored = { suggestion: WorkloadSuggestion; gain: number; left: number };

/** How much the picked tile gains, or null when the change does not help or makes another
 *  tile over-full (or an over-full one fuller). `left` is the overload that remains in all. */
const score = (
    before: WorkloadGrid,
    after: WorkloadGrid,
    { personId, columnKey }: Picked
): { gain: number; left: number } | null => {
    const beforePeople = new Map(before.people.map((p) => [p.id, p]));
    const capacity = new Map(after.columns.map((c) => [c.key, c.capacity]));
    let left = 0;
    for (const person of after.people) {
        for (const [key, cell] of person.cells) {
            const room = capacity.get(key) ?? 0;
            left += overload(cell.amount, room);
            if (person.id === personId && key === columnKey) continue;
            const was = beforePeople.get(person.id)?.cells.get(key)?.amount ?? 0;
            if (isOverFull(cell.amount, room) && written(cell.amount) > written(was)) return null;
        }
    }
    const was = beforePeople.get(personId)?.cells.get(columnKey)?.amount ?? 0;
    const now = after.people.find((p) => p.id === personId)?.cells.get(columnKey)?.amount ?? 0;
    const column = before.columns.find((c) => c.key === columnKey);
    if (!column || written(now) >= written(was)) return null;
    const gain = overload(was, column.capacity) - overload(now, capacity.get(columnKey) ?? 0);
    return gain > 0 ? { gain, left } : null;
};

/** The smallest room a person has left in the tiles the task would fill, once they hold it. */
const roomFor = (
    grid: WorkloadGrid,
    columnOf: (day: string) => WorkloadColumn | undefined,
    personId: string,
    task: ScheduledTask
): number => {
    const spread = workloadSpread(task);
    if (!spread) return -Infinity;
    const share = new Map<WorkloadColumn, number>();
    for (const day of spread.days) {
        const column = columnOf(day);
        if (column) share.set(column, (share.get(column) ?? 0) + spread.perDay);
    }
    const cells = grid.people.find((p) => p.id === personId)?.cells;
    let room = Infinity;
    for (const [column, amount] of share)
        room = Math.min(room, column.capacity - (cells?.get(column.key)?.amount ?? 0) - amount);
    return room;
};

export const suggestWorkloadFixes = ({
    graph,
    schedule,
    grid,
    personId,
    columnKey,
    skipTaskIds,
}: {
    graph: TaskGraph;
    schedule: Schedule;
    grid: WorkloadGrid;
    personId: string;
    columnKey: string;
    /** Tasks with a change already waiting. */
    skipTaskIds?: ReadonlySet<number>;
}): WorkloadSuggestion[] => {
    const today = schedule.today;
    const column = grid.columns.find((c) => c.key === columnKey);
    const cell = grid.people.find((p) => p.id === personId)?.cells.get(columnKey);
    // Nobody's row is not a person with too much: it is work waiting for one.
    if (!today || !column || !cell || personId === NO_ASSIGNEE) return [];
    if (!isOverFull(cell.amount, column.capacity)) return [];

    const rows = new Map(graph.tasks.map((row) => [Number(row.id), row]));
    const people = new Map<string, TaskAssignee>();
    for (const row of graph.tasks) {
        if (!row.assigneeId || row.assigneeId === personId || people.has(row.assigneeId)) continue;
        people.set(row.assigneeId, {
            userId: row.assigneeId,
            name: row.assigneeName,
            email: row.assigneeEmail,
            imgPath: row.assigneeImgPath,
        });
    }
    // Columns are keyed by their first day.
    const columnOf = (day: string): WorkloadColumn | undefined => {
        let found: WorkloadColumn | undefined;
        for (const c of grid.columns) {
            if (c.key > day) break;
            found = c;
        }
        return found;
    };
    const tried = (next: TaskGraph, nextSchedule: Schedule) =>
        score(grid, buildWorkloadGrid(next, nextSchedule, today, undefined, grid.unit), {
            personId,
            columnKey,
        });

    const found: Scored[] = [];
    const parts = cell.parts
        .filter(({ task }) => !skipTaskIds?.has(task.taskId))
        .filter(({ task }) => rows.get(task.taskId)?.isMilestone !== true)
        .slice(0, MAX_TASKS_TRIED);
    for (const { task } of parts) {
        const row = rows.get(task.taskId);
        if (!row) continue;
        const best: Scored[] = [];

        // A worked-out date has nothing to move, a late task is not one with time to spare.
        const dueDate = nextWorkingDay(row.dueDate);
        if (dueDate && !task.estimated && !task.late && (task.spareDays ?? 0) >= 1) {
            const next = {
                ...graph,
                tasks: graph.tasks.map((r) => (r === row ? { ...r, dueDate } : r)),
            };
            const result = tried(next, computeSchedule(next, today, schedule.options));
            if (result) {
                best.push({
                    suggestion: {
                        kind: "later",
                        taskId: task.taskId,
                        dueDate,
                        fromDueDate: row.dueDate as string,
                    },
                    ...result,
                });
            }
        }

        const candidates = [...people.values()]
            .map((person) => ({ person, room: roomFor(grid, columnOf, person.userId, task) }))
            .filter(({ room }) => room > -0.05)
            .sort(
                (a, b) =>
                    b.room - a.room ||
                    compareText(a.person.name ?? "", b.person.name ?? "") ||
                    (a.person.userId < b.person.userId ? -1 : 1)
            )
            .slice(0, PEOPLE_TRIED);
        for (const { person } of candidates) {
            // Who holds a task moves no date: the same schedule with the one row moved.
            const result = tried(graph, {
                ...schedule,
                tasks: schedule.tasks.map((s) =>
                    s === task ? { ...s, assigneeId: person.userId } : s
                ),
            });
            if (!result) continue;
            best.push({
                suggestion: {
                    kind: "reassign",
                    taskId: task.taskId,
                    to: person,
                    fromAssigneeId: personId,
                },
                ...result,
            });
            break;
        }
        // One suggestion per task: `sort` keeps "+1 day", which tells nobody, on a tie.
        best.sort((a, b) => b.gain - a.gain || a.left - b.left);
        if (best[0]) found.push(best[0]);
    }

    return found
        .sort(
            (a, b) =>
                b.gain - a.gain ||
                a.left - b.left ||
                Number(a.suggestion.kind === "reassign") -
                    Number(b.suggestion.kind === "reassign") ||
                a.suggestion.taskId - b.suggestion.taskId
        )
        .slice(0, MAX_SUGGESTIONS)
        .map((s) => s.suggestion);
};
