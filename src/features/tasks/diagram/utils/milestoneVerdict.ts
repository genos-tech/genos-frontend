// Will each milestone of a project make its date? (MIP-3136, drawings in MIP-3135.) One verdict
// per milestone, read by the project Runway and by the milestone cards, so the window never shows
// two answers. The days come from `computeSchedule`, run once per milestone. Pure.

import { compareText } from "../../../../i18n/collate";
import type { TaskTableProps } from "../../../../types/tasks";
import { isOpenBlockerStatus } from "../../utils/blockerStatus";
import { effectiveStatusOf, selectAncestorVerdicts } from "../../utils/closedByAncestor";
import { computeTaskWeight } from "../../utils/taskWeight";
import type { TaskGraph } from "../types";
import { computeSchedule } from "./computeSchedule";
import { drawnStartDay, isoOfDay } from "./lineMapGeometry";
import type { ScheduleHealthTone } from "./scheduleStatus";
import type { WorkingDays } from "./workingDays";

export type MilestoneVerdict = "late" | "miss" | "wait" | "ok" | "noDate" | "empty";

export const VERDICT_ORDER: readonly MilestoneVerdict[] = [
    "late",
    "miss",
    "wait",
    "ok",
    "noDate",
    "empty",
];

/** The colour a verdict speaks in; the two that judge nothing have none. */
export const VERDICT_TONE: Record<MilestoneVerdict, ScheduleHealthTone | null> = {
    late: "behind",
    miss: "behind",
    wait: "at-risk",
    ok: "on-track",
    noDate: null,
    empty: null,
};

export type MilestoneStanding = {
    verdict: MilestoneVerdict;
    /** The date it is judged against (YYYY-MM-DD): its due date, else its sprint's end. */
    due: string | null;
    dueFrom: "due" | "sprint" | null;
    /** Earliest finish of the tasks not due after `due`. Null without a date or such a task. */
    finish: string | null;
    /** Open work items (a task with open sub-tasks counts as its sub-tasks). */
    open: number;
    /** Of those, Pending, Blocked or behind an open blocker. */
    waiting: number;
    /** Open work items with their own due date after `due`. */
    dueAfter: number;
    /** Open work items whose own due date has passed. */
    overdue: number;
    /** The milestone's own saved start date (MIP-3227). */
    savedStart?: string | null;
    /** Where the first of its open tasks' lines starts: the estimate where none is saved. */
    start?: string | null;
    /** The working days the finish was worked out in. */
    workingDays?: WorkingDays;
};

type Edges = TaskGraph["dependencyEdges"];

const day = (iso: string | null | undefined): string | null => (iso ? iso.slice(0, 10) : null);

export const milestoneStanding = (
    milestone: TaskTableProps,
    /** Every task under the milestone, its own row not included. */
    tasks: readonly TaskTableProps[],
    dependencyEdges: Edges,
    todayIso: string,
    sprintEnd: string | null,
    workingDays?: WorkingDays
): MilestoneStanding => {
    const ownDue = day(milestone.dueDate);
    const due = ownDue ?? day(sprintEnd);
    const scheduleOf = (rows: readonly TaskTableProps[]) =>
        computeSchedule(
            {
                rootTaskId: Number(milestone.id),
                tasks: [milestone, ...rows],
                externalTasks: [],
                dependencyEdges,
            },
            todayIso,
            { sprintEnd, workingDays }
        );

    const schedule = scheduleOf(tasks);
    const open = schedule.tasks.length;
    const waiting = schedule.tasks.filter((t) => t.group === "waiting").length;
    // Another milestone blocks this one as a whole: seen from the project it waits, also when
    // some of its tasks have nothing of their own to wait for.
    const held = (schedule.rootBlockerIds?.length ?? 0) > 0;
    const overdue = schedule.tasks.filter((t) => t.overdue).length;

    // A task due later than the milestone is left out of the finish: one far-off date (a yearly
    // renewal) would otherwise decide everything.
    const after = new Set<number>();
    if (due != null) {
        const dueOf = new Map(tasks.map((t) => [Number(t.id), day(t.dueDate)]));
        for (const t of schedule.tasks) {
            const own = dueOf.get(t.taskId);
            if (own != null && own > due && own >= todayIso) after.add(t.taskId);
        }
    }
    const finish =
        due == null
            ? null
            : after.size === 0
              ? schedule.expectedFinish
              : scheduleOf(tasks.filter((t) => !after.has(Number(t.id)))).expectedFinish;

    const verdict: MilestoneVerdict =
        open === 0
            ? "empty"
            : due == null
              ? "noDate"
              : due < todayIso
                ? "late"
                : after.size === open || (finish != null && finish > due)
                  ? "miss"
                  : held || waiting === open
                    ? "wait"
                    : "ok";

    return {
        verdict,
        savedStart: day(milestone.startDate),
        start: schedule.tasks.reduce<string | null>((first, t) => {
            // Where its own map draws the line's start: days of work back from the finish.
            const day = drawnStartDay(t, workingDays);
            const iso = day == null ? null : isoOfDay(day);
            return iso != null && (first == null || iso < first) ? iso : first;
        }, null),
        due,
        dueFrom: ownDue != null ? "due" : due != null ? "sprint" : null,
        finish,
        open,
        waiting,
        dueAfter: after.size,
        overdue,
        workingDays,
    };
};

export type MilestoneRow = MilestoneStanding & {
    /** The milestone's backing task. */
    taskId: number;
    displayId: string | null;
    title: string | null;
    closed: number;
    total: number;
    weight: number;
    /** Display ids of the open milestones with a task blocking one here, and the reverse. */
    waitsOn: string[];
    holdsUp: string[];
    /** The same links by backing task id, for the project Line map (MIP-3138). */
    waitsOnIds: number[];
};

export type ProjectStandings = {
    /** In the order shown: by verdict, then the next date first (none last), then Weight. */
    rows: MilestoneRow[];
    counts: Record<MilestoneVerdict, number>;
    closed: number;
    total: number;
    /** The nearest date, today or later, of a milestone with open tasks. */
    nextDue: { date: string; count: number } | null;
};

/** Every open milestone of a milestone graph, judged. */
export const projectStandings = (
    graph: TaskGraph,
    todayIso: string,
    sprintEndByTaskId: ReadonlyMap<number, string>
): ProjectStandings => {
    const tasksByMilestone = graph.milestoneWork?.tasksByMilestone;
    const edges = graph.milestoneWork?.dependencyEdges ?? [];
    const milestones = graph.tasks.filter(
        (t) => t.id != null && t.isMilestone === true && isOpenBlockerStatus(t.status)
    );

    const rows: MilestoneRow[] = milestones.map((m) => {
        const taskId = Number(m.id);
        const progress = graph.milestoneProgress?.get(taskId) ?? { total: 0, closed: 0 };
        return {
            ...milestoneStanding(
                m,
                tasksByMilestone?.get(taskId) ?? [],
                edges,
                todayIso,
                sprintEndByTaskId.get(taskId) ?? null,
                graph.workingDays
            ),
            taskId,
            displayId: m.displayId ?? null,
            title: m.title ?? null,
            closed: progress.closed,
            total: progress.total,
            weight: computeTaskWeight(m),
            waitsOn: [],
            holdsUp: [],
            waitsOnIds: [],
        };
    });

    // Links: an open task of one milestone blocks an open task of another.
    const rowById = new Map(rows.map((r) => [r.taskId, r]));
    const owner = new Map<number, MilestoneRow>();
    const openIds = new Set<number>();
    for (const m of milestones) {
        const taskId = Number(m.id);
        const all = [m, ...(tasksByMilestone?.get(taskId) ?? [])];
        const verdicts = selectAncestorVerdicts(all);
        for (const t of all) {
            owner.set(Number(t.id), rowById.get(taskId)!);
            if (isOpenBlockerStatus(effectiveStatusOf(t, verdicts))) openIds.add(Number(t.id));
        }
    }
    const waitsOn = new Map<MilestoneRow, Set<MilestoneRow>>();
    for (const e of edges) {
        const blocker = owner.get(e.blockerTaskId);
        const blocked = owner.get(e.blockedTaskId);
        if (!blocker || !blocked || blocker === blocked) continue;
        if (!openIds.has(e.blockerTaskId) || !openIds.has(e.blockedTaskId)) continue;
        const set = waitsOn.get(blocked) ?? new Set<MilestoneRow>();
        waitsOn.set(blocked, set.add(blocker));
    }
    const name = (r: MilestoneRow) => r.displayId ?? r.title ?? String(r.taskId);
    for (const [blocked, blockers] of waitsOn) {
        for (const blocker of blockers) {
            blocked.waitsOn.push(name(blocker));
            blocked.waitsOnIds.push(blocker.taskId);
            blocker.holdsUp.push(name(blocked));
        }
    }
    for (const r of rows) {
        r.waitsOn.sort(compareText);
        r.holdsUp.sort(compareText);
    }

    rows.sort(
        (a, b) =>
            VERDICT_ORDER.indexOf(a.verdict) - VERDICT_ORDER.indexOf(b.verdict) ||
            compareText(a.due ?? "9999", b.due ?? "9999") ||
            b.weight - a.weight ||
            compareText(a.displayId ?? "", b.displayId ?? "")
    );

    const counts: Record<MilestoneVerdict, number> = {
        late: 0,
        miss: 0,
        wait: 0,
        ok: 0,
        noDate: 0,
        empty: 0,
    };
    let closed = 0;
    let total = 0;
    let next: string | null = null;
    for (const r of rows) {
        counts[r.verdict] += 1;
        closed += r.closed;
        total += r.total;
        if (r.open > 0 && r.due != null && r.due >= todayIso && (next == null || r.due < next)) {
            next = r.due;
        }
    }
    const nextDue =
        next == null
            ? null
            : { date: next, count: rows.filter((r) => r.open > 0 && r.due === next).length };

    return { rows, counts, closed, total, nextDue };
};

export type ClosedMilestone = Pick<
    MilestoneRow,
    "taskId" | "displayId" | "title" | "closed" | "total"
>;

/** The milestones that are done with (Closed or Rejected): listed, not judged (MIP-3150). */
export const closedMilestones = (graph: TaskGraph): ClosedMilestone[] =>
    graph.tasks
        .filter(
            (t) =>
                t.id != null &&
                t.isMilestone === true &&
                t.status !== "Deleted" &&
                !isOpenBlockerStatus(t.status)
        )
        .map((t) => {
            const taskId = Number(t.id);
            const progress = graph.milestoneProgress?.get(taskId) ?? { total: 0, closed: 0 };
            return {
                taskId,
                displayId: t.displayId ?? null,
                title: t.title ?? null,
                closed: progress.closed,
                total: progress.total,
            };
        })
        .sort((a, b) => compareText(a.displayId ?? "", b.displayId ?? ""));
