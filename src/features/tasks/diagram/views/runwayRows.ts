// What the Runway view draws (MIP-3114, plan MIP-2961): the open work items from the schedule,
// ranked inside three groups, plus the finished tasks when they are shown. Pure: no React.

import { compareText } from "../../../../i18n/collate";
import type { TaskTableProps } from "../../../../types/tasks";
import type { TaskGraph } from "../types";
import type { Schedule, ScheduledTask } from "../utils/computeSchedule";
import { finishedTasks } from "../utils/finishedTasks";

export type RunwayGroup = "now" | "waiting" | "done";

export type RunwayRow = {
    taskId: number;
    displayId: string | null;
    title: string | null;
    assigneeId: string | null;
    assigneeName: string | null;
    group: RunwayGroup;
    /** Expected finish (open work) or the due date (done). Null when there is none. */
    end: string | null;
    /** The date is worked out, not set by anyone: drawn dashed with "~". */
    estimated: boolean;
    late: boolean;
    /** Working days between expected end and latest end; negative = over. Null without both. */
    spareDays: number | null;
    /** The task's own status is WIP: the row says "in progress" instead of offering Start. */
    inProgress: boolean;
    /** The task's own status, as the project calls it. */
    status: string | null;
    customStatusId: number | null;
    projectId: number | null;
    /** Ids of the open work items that block this one. */
    waitsOn: number[];
    /** Ids of the open work items that wait on this one. */
    unlocks: number[];
    /** Open blockers outside this graph. */
    outsideBlockers: number;
    /** Finish pushed past the due date by what it waits on, or a start after the due date. */
    pushed?: boolean;
    /** The due date itself has passed. */
    overdue?: boolean;
    startsAfterDue?: boolean;
    /** Its start date has passed and it is still Open (MIP-3227). */
    shouldHaveStarted?: boolean;
    /** The task's own dates, for the date picker: only what a person set. */
    startDate: string | null;
    dueDate: string | null;
};

export type RunwayItem =
    | { kind: "header"; group: RunwayGroup; count: number }
    | { kind: "row"; row: RunwayRow };

const GROUP_ORDER: readonly RunwayGroup[] = ["now", "waiting", "done"];

/** Least spare days first; a row with no spare figure goes last, then the earlier finish. */
const bySpare = (a: RunwayRow, b: RunwayRow): number => {
    if (a.spareDays !== b.spareDays) {
        if (a.spareDays == null) return 1;
        if (b.spareDays == null) return -1;
        return a.spareDays - b.spareDays;
    }
    if (a.end !== b.end) {
        if (a.end == null) return 1;
        if (b.end == null) return -1;
        return a.end < b.end ? -1 : 1;
    }
    return compareText(a.displayId ?? "", b.displayId ?? "");
};

const rowOfOpen = (
    s: ScheduledTask,
    task: TaskTableProps | undefined,
    unlocks: number[],
    today: string | undefined
): RunwayRow => ({
    pushed: s.pushed,
    overdue: s.overdue,
    startsAfterDue: s.startsAfterDue,
    shouldHaveStarted:
        !!s.savedStart &&
        !!today &&
        s.savedStart < today &&
        (task?.status ?? "").toLowerCase() === "open",
    taskId: s.taskId,
    displayId: s.displayId,
    title: s.title,
    assigneeId: s.assigneeId,
    assigneeName: task?.assigneeName ?? null,
    group: s.group,
    end: s.end,
    estimated: s.estimated,
    late: s.late,
    spareDays: s.spareDays,
    inProgress: (task?.status ?? "").toLowerCase() === "wip",
    status: task?.status ?? null,
    customStatusId: task?.customStatusId ?? null,
    projectId: task?.projectId ?? null,
    waitsOn: s.waitingOn,
    unlocks,
    outsideBlockers: s.outsideBlockers,
    startDate: task?.startDate ?? null,
    dueDate: task?.dueDate ?? null,
});

/** The rows, grouped and ranked. Done rows appear only while closed tasks are shown. */
export const buildRunwayRows = (
    graph: TaskGraph,
    schedule: Schedule,
    hideClosed: boolean
): RunwayRow[] => {
    const byTask = new Map<number, TaskTableProps>();
    for (const t of graph.tasks) if (t.id != null) byTask.set(Number(t.id), t);

    const unlocks = new Map<number, number[]>();
    for (const s of schedule.tasks) {
        for (const b of s.waitingOn) {
            const list = unlocks.get(b);
            if (list) list.push(s.taskId);
            else unlocks.set(b, [s.taskId]);
        }
    }

    const rows: RunwayRow[] = schedule.tasks.map((s) =>
        rowOfOpen(s, byTask.get(s.taskId), unlocks.get(s.taskId) ?? [], schedule.today)
    );

    if (!hideClosed) {
        for (const t of finishedTasks(graph)) {
            rows.push({
                taskId: Number(t.id),
                displayId: t.displayId ?? null,
                title: t.title ?? null,
                assigneeId: t.assigneeId ?? null,
                assigneeName: t.assigneeName ?? null,
                group: "done",
                end: t.dueDate ?? null,
                estimated: false,
                late: false,
                spareDays: null,
                inProgress: false,
                status: t.status ?? null,
                customStatusId: t.customStatusId ?? null,
                projectId: t.projectId ?? null,
                waitsOn: [],
                unlocks: [],
                outsideBlockers: 0,
                startDate: t.startDate ?? null,
                dueDate: t.dueDate ?? null,
            });
        }
    }

    const rank = (g: RunwayGroup) => GROUP_ORDER.indexOf(g);
    return rows.sort((a, b) => rank(a.group) - rank(b.group) || bySpare(a, b));
};

/** The flat list the virtual list draws: a header, then its rows, for each group with a row. */
export const runwayItems = (rows: readonly RunwayRow[]): RunwayItem[] => {
    const items: RunwayItem[] = [];
    for (const group of GROUP_ORDER) {
        const inGroup = rows.filter((r) => r.group === group);
        if (inGroup.length === 0) continue;
        items.push({ kind: "header", group, count: inGroup.length });
        for (const row of inGroup) items.push({ kind: "row", row });
    }
    return items;
};
