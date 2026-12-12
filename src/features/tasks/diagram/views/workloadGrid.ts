// The Workload view's grid (MIP-3115, plan MIP-2961): people by days (or weeks), and which
// tasks fill each tile. Pure: reads the result of `computeSchedule`, draws and saves nothing.

import { compareText } from "../../../../i18n/collate";
import type { TaskGraph } from "../types";
import {
    NO_ASSIGNEE,
    workdaysFromIso,
    workloadSpread,
    type Schedule,
    type ScheduledTask,
} from "../utils/computeSchedule";

/** A grid that would run further than this many working days draws one column per week. */
export const WEEKLY_AFTER_WORKDAYS = 30;
/** Over capacity by more than this factor is red; over capacity at all is amber. */
export const FAR_OVER = 1.4;

export type WorkloadUnit = "day" | "week";

export type WorkloadColumn = {
    /** The day, or the first day drawn of the week (YYYY-MM-DD). */
    key: string;
    /** Days of work one person can take in this column: its working days from today on. */
    capacity: number;
    containsToday: boolean;
};

export type WorkloadPart = { task: ScheduledTask; amount: number };
export type WorkloadCell = { amount: number; parts: WorkloadPart[] };

export type WorkloadPerson = {
    /** `NO_ASSIGNEE` for the row of tasks nobody has. */
    id: string;
    name: string | null;
    /** Days of work of all their open tasks. */
    totalDays: number;
    /** By column key; a column without work has no entry. */
    cells: Map<string, WorkloadCell>;
};

export type WorkloadGrid = {
    unit: WorkloadUnit;
    columns: WorkloadColumn[];
    people: WorkloadPerson[];
    /** Working days from today to the target, both included. Null without a target ahead. */
    daysLeft: number | null;
};

export type WorkloadTone = "free" | "ok" | "warning" | "danger";

/** The tile's tone, from the amount as it is written (one decimal). */
export const workloadTone = (amount: number, capacity: number): WorkloadTone => {
    if (amount <= 0) return "free";
    const shown = Math.round(amount * 10) / 10;
    if (shown > Math.round(capacity * FAR_OVER * 10) / 10) return "danger";
    return shown > capacity ? "warning" : "ok";
};

/** The Monday of the week of a YYYY-MM-DD day. */
const weekOfIso = (iso: string): string => {
    const [y, m, d] = iso.split("-").map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
    return date.toISOString().slice(0, 10);
};

export const buildWorkloadGrid = (
    graph: TaskGraph,
    schedule: Schedule,
    todayIso: string,
    myUserId?: string
): WorkloadGrid => {
    const spreads = schedule.tasks.flatMap((task) => {
        const spread = workloadSpread(task);
        return spread ? [{ task, ...spread }] : [];
    });

    // From today to the target, further when work runs past it.
    let last = todayIso;
    for (const iso of [schedule.target, schedule.expectedFinish])
        if (iso != null && iso > last) last = iso;
    for (const s of spreads) {
        const end = s.days[s.days.length - 1];
        if (end > last) last = end;
    }
    const days = spreads.length === 0 ? [] : workdaysFromIso(todayIso, last);
    const unit: WorkloadUnit = days.length > WEEKLY_AFTER_WORKDAYS + 1 ? "week" : "day";

    const columns: WorkloadColumn[] = [];
    const columnOf = new Map<string, WorkloadColumn>();
    let week: string | null = null;
    for (const day of days) {
        const monday = unit === "week" ? weekOfIso(day) : day;
        if (monday !== week) {
            week = monday;
            columns.push({ key: day, capacity: 0, containsToday: false });
        }
        const column = columns[columns.length - 1];
        column.capacity += 1;
        if (day === todayIso) column.containsToday = true;
        columnOf.set(day, column);
    }

    const names = new Map<string, string>();
    for (const row of graph.tasks)
        if (row.assigneeId && row.assigneeName) names.set(row.assigneeId, row.assigneeName);

    const people = new Map<string, WorkloadPerson>();
    for (const { task, days: taskDays, perDay } of spreads) {
        const id = task.assigneeId ?? NO_ASSIGNEE;
        let person = people.get(id);
        if (!person) {
            person = { id, name: names.get(id) ?? null, totalDays: 0, cells: new Map() };
            people.set(id, person);
        }
        person.totalDays += perDay * taskDays.length;
        for (const day of taskDays) {
            const column = columnOf.get(day);
            if (!column) continue;
            let cell = person.cells.get(column.key);
            if (!cell) person.cells.set(column.key, (cell = { amount: 0, parts: [] }));
            cell.amount += perDay;
            // Tasks are added one at a time, so this task's part, if any, is the last one.
            const part = cell.parts[cell.parts.length - 1];
            if (part?.task === task) part.amount += perDay;
            else cell.parts.push({ task, amount: perDay });
        }
    }
    for (const person of people.values())
        for (const cell of person.cells.values())
            cell.parts.sort((a, b) => b.amount - a.amount || a.task.taskId - b.task.taskId);

    // The signed-in person first, then by name, the row of nobody last.
    const rank = (p: WorkloadPerson) => (p.id === myUserId ? 0 : p.id === NO_ASSIGNEE ? 2 : 1);
    const sorted = [...people.values()].sort(
        (a, b) =>
            rank(a) - rank(b) ||
            compareText(a.name ?? "", b.name ?? "") ||
            (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    );

    const target = schedule.target;
    const daysLeft =
        target != null && target >= todayIso ? workdaysFromIso(todayIso, target).length : null;

    return { unit, columns, people: sorted, daysLeft };
};
