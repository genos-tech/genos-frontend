// Schedule maths for the task graph (MIP-3110, plan MIP-2961): the numbers the schedule views
// (Runway, Line map, Workload) draw, worked out from a loaded `TaskGraph`. Pure: no React, no
// network, nothing saved. Worked-out dates are only ever drawn, never written to a task.
//
// Rules, in short:
// - A WORK ITEM is an open task with no open sub-task. A parent is a heading: a link to or from
//   it applies to its open work items, and its due date caps how late they may end.
// - Days are Monday to Friday. Days of work come from the effort level (`effortDays`).
// - Forward pass: a dated task ends on its due date, or later when a blocker ends late; a late
//   task is expected the next working day at the earliest; an undated task (`estimateUndated`)
//   starts today or after its last blocker and takes its days of work.
// - Backward pass: from the target (the root's due date, else the sprint end, else the latest
//   expected date). Spare days = latest end - expected end, in working days.
// - A blocker outside the graph makes a task wait but adds no days.
// - A cycle in bad data is cut at the task met first, so the pass always ends.

import { parseCalendarDate } from "../../../../utils/calendarDate";
import { isOpenBlockerStatus } from "../../utils/blockerStatus";
import { effectiveStatusOf, selectAncestorVerdicts } from "../../utils/closedByAncestor";
import type { TaskGraph } from "../types";

/** The key of tasks without an assignee in `Schedule.load`. */
export const NO_ASSIGNEE = "";

export type ScheduleOptions = {
    /** Days of work per effort level (`Minimal` ... `Extensive`). */
    effortDays: Readonly<Record<string, number>>;
    /** Days of work when no effort is set, or the level is not in `effortDays`. */
    defaultEffortDays: number;
    /** Work out a date for tasks without a due date (drawn dashed). Off: they get no dates. */
    estimateUndated: boolean;
    /** End of the root's sprint (YYYY-MM-DD): the target when the root has no due date. */
    sprintEnd?: string | null;
};

export const DEFAULT_SCHEDULE_OPTIONS: ScheduleOptions = {
    effortDays: { Minimal: 1, Low: 1, Moderate: 2, High: 3, Extensive: 5 },
    defaultEffortDays: 1,
    estimateUndated: true,
    sprintEnd: null,
};

export type ScheduleGroup = "now" | "waiting";
export type TargetSource = "rootDue" | "sprintEnd" | "latestDate" | "none";

export type ScheduledTask = {
    taskId: number;
    displayId: string | null;
    title: string | null;
    assigneeId: string | null;
    effortDays: number;
    /** Earliest day the work can start (YYYY-MM-DD). Null when undated and `estimateUndated` is off. */
    start: string | null;
    /** Expected finish (YYYY-MM-DD). Null when undated and `estimateUndated` is off. */
    end: string | null;
    /** No due date: `start` and `end` are worked out, not set by anyone. */
    estimated: boolean;
    /** Due date already passed: expected the next working day at the earliest. */
    late: boolean;
    /** Latest end that still meets the target. Null when there is no target. */
    latestEnd: string | null;
    /** Working days between expected end and latest end; negative = over. Null without dates. */
    spareDays: number | null;
    /** `now`: Open or WIP with no open blocker. `waiting`: Pending, Blocked or has an open blocker. */
    group: ScheduleGroup;
    /** Ids of the open work items in this graph that block it. */
    waitingOn: number[];
    /** Open blockers outside this graph: they hold the task back and add no days. */
    outsideBlockers: number;
};

export type Schedule = {
    /** The day the schedule was worked out for (YYYY-MM-DD). */
    today?: string;
    /** The options it was worked out with, so a what-if run can use the same. */
    options?: ScheduleOptions;
    /** Open work items in dependency order (blockers first). */
    tasks: ScheduledTask[];
    byId: Map<number, ScheduledTask>;
    /** The date spare days count back from (YYYY-MM-DD), null when there is no open work. */
    target: string | null;
    targetSource: TargetSource;
    /** The latest expected finish over all work items. */
    expectedFinish: string | null;
    /** Per assignee (`NO_ASSIGNEE` for none): working day (YYYY-MM-DD) -> days of work that day. */
    load: Map<string, Map<string, number>>;
};

// ---- working-day arithmetic on epoch day numbers (days since 1970-01-01, UTC, no time zone) ----

const floorDiv = (a: number, b: number): number => Math.floor(a / b);

// Epoch day 4 is a Monday: `(n + 3) mod 7` is 0 for Monday ... 6 for Sunday.
const weekOf = (n: number): number => floorDiv(n + 3, 7);
const dayInWeek = (n: number): number => n + 3 - weekOf(n) * 7;
const isWorkday = (n: number): boolean => dayInWeek(n) < 5;
/** Working days up to and including day n, counted from the epoch. */
const workdaysUpTo = (n: number): number => weekOf(n) * 5 + Math.min(dayInWeek(n) + 1, 5);
const nthWorkday = (count: number): number => {
    const w = floorDiv(count - 1, 5);
    return w * 7 - 3 + (count - 1 - w * 5);
};

/** `k` working days after day `n` (before it for negative `k`); `k` = 0 is `n` itself. */
const addWorkdays = (n: number, k: number): number => {
    if (k === 0) return n;
    if (k > 0) return nthWorkday(workdaysUpTo(n) + k);
    return nthWorkday(workdaysUpTo(n) - (isWorkday(n) ? 1 : 0) + k + 1);
};

/** Working days from `a` to `b` (negative when `b` is before `a`). */
const workdaysBetween = (a: number, b: number): number => workdaysUpTo(b) - workdaysUpTo(a);

const nextWorkday = (n: number): number => (isWorkday(n) ? n : addWorkdays(n, 1));

const dayNumber = (iso: string | null | undefined): number | null => {
    const d = parseCalendarDate(iso);
    // The calendar day's own year, month and day: the same number in every time zone.
    return d == null
        ? null
        : Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
};

const pad2 = (v: number): string => String(v).padStart(2, "0");
// The day number's own calendar date (read as UTC parts: it is no instant, so no time zone applies).
const isoOf = (n: number): string => {
    const d = new Date(n * 86_400_000);
    return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
};

/** The Monday of the week of a YYYY-MM-DD day; the input itself when it is not a date. */
export const weekStartIso = (iso: string): string => {
    const n = dayNumber(iso);
    return n == null ? iso : isoOf(weekOf(n) * 7 - 3);
};

/** The working days (YYYY-MM-DD) from `a` to `b`, both included; empty when `b` is before `a`. */
export const workdaysFromIso = (a: string, b: string): string[] => {
    const from = dayNumber(a);
    const to = dayNumber(b);
    const out: string[] = [];
    if (from == null || to == null) return out;
    for (let d = from; d <= to; d++) if (isWorkday(d)) out.push(isoOf(d));
    return out;
};

/** How one work item's days of work are spread: the working days it may occupy and the share of
 *  each. An undated task is spread from its earliest start to its latest end; a late one counts
 *  one day. Null when the task has no dates. `Schedule.load` is the sum of these. */
export const workloadSpread = (
    task: Pick<ScheduledTask, "start" | "end" | "estimated" | "late" | "latestEnd" | "effortDays">
): { days: string[]; perDay: number } | null => {
    const from = dayNumber(task.start);
    const end = dayNumber(task.end);
    if (from == null || end == null) return null;
    const latest = dayNumber(task.latestEnd);
    const last = task.estimated && latest != null ? Math.max(latest, end) : end;
    const days: string[] = [];
    for (let d = from; d <= last; d++) if (isWorkday(d)) days.push(isoOf(d));
    // A due date on a weekend can fall before the first working day: the work goes on that day.
    if (days.length === 0) days.push(isoOf(nextWorkday(Math.max(from, last))));
    return { days, perDay: (task.late ? 1 : task.effortDays) / days.length };
};

// ---- the schedule ----

const OPEN_WAITING = new Set(["pending", "blocked"]);

export const computeSchedule = (
    graph: TaskGraph,
    todayIso: string,
    options: Partial<ScheduleOptions> = {}
): Schedule => {
    const opts: ScheduleOptions = { ...DEFAULT_SCHEDULE_OPTIONS, ...options };
    const empty: Schedule = {
        options: opts,
        tasks: [],
        byId: new Map(),
        target: null,
        targetSource: "none",
        expectedFinish: null,
        load: new Map(),
    };
    const today = dayNumber(todayIso);
    if (today == null) return empty;

    // 1. Which tasks are open. "Done" is what the closed-ancestor rule reads, as the blocker badge does.
    const verdicts = selectAncestorVerdicts(graph.tasks);
    const rows = new Map<string, (typeof graph.tasks)[number]>();
    for (const t of graph.tasks) if (t.id != null) rows.set(String(t.id), t);
    const isOpen = (id: string): boolean => {
        const t = rows.get(id);
        return t != null && isOpenBlockerStatus(effectiveStatusOf(t, verdicts));
    };

    const children = new Map<string, string[]>();
    for (const [id, t] of rows) {
        if (!isOpen(id) || t.parentTaskId == null) continue;
        const parent = String(t.parentTaskId);
        if (!rows.has(parent)) continue;
        const list = children.get(parent);
        if (list) list.push(id);
        else children.set(parent, [id]);
    }
    const rootId = String(graph.rootTaskId);
    const isHeading = (id: string): boolean =>
        children.has(id) || (id === rootId && rows.get(id)?.isMilestone === true);

    const workItems: string[] = [];
    for (const id of rows.keys()) if (isOpen(id) && !isHeading(id)) workItems.push(id);
    const index = new Map(workItems.map((id, i) => [id, i]));
    const n = workItems.length;
    if (n === 0) return empty;

    // The open work items under a task (itself when it is one).
    const leafMemo = new Map<string, number[]>();
    const leavesOf = (id: string): number[] => {
        const hit = leafMemo.get(id);
        if (hit) return hit;
        leafMemo.set(id, []); // a parent loop in bad data ends here
        const i = index.get(id);
        let out: number[];
        if (i != null) out = [i];
        else {
            out = [];
            for (const c of children.get(id) ?? []) out.push(...leavesOf(c));
        }
        leafMemo.set(id, out);
        return out;
    };

    // The earliest due date of the open headings above a work item caps how late it may end.
    const capOf = (id: string): number => {
        let cap = Infinity;
        const seen = new Set<string>();
        let cur = rows.get(id)?.parentTaskId;
        while (cur != null && !seen.has(String(cur))) {
            const key = String(cur);
            seen.add(key);
            const parent = rows.get(key);
            if (!parent) break;
            const due = dayNumber(parent.dueDate);
            if (due != null && isOpen(key)) cap = Math.min(cap, due);
            cur = parent.parentTaskId;
        }
        return cap;
    };

    // 2. Links between work items; blockers outside the graph only count.
    const preds: number[][] = Array.from({ length: n }, () => []);
    const succs: number[][] = Array.from({ length: n }, () => []);
    const outside = new Array<number>(n).fill(0);
    const edgeSeen = new Set<number>();
    for (const e of graph.dependencyEdges) {
        const blockedKey = String(e.blockedTaskId);
        const blockerKey = String(e.blockerTaskId);
        if (!rows.has(blockedKey)) continue; // the blocked side is a ghost: nothing to schedule
        const blocked = leavesOf(blockedKey);
        if (blocked.length === 0) continue;
        if (rows.has(blockerKey)) {
            for (const a of leavesOf(blockerKey)) {
                for (const b of blocked) {
                    if (a === b) continue;
                    const key = a * n + b;
                    if (edgeSeen.has(key)) continue;
                    edgeSeen.add(key);
                    succs[a].push(b);
                    preds[b].push(a);
                }
            }
        } else {
            const status = e.blockerStatus ?? e.otherStatus?.status;
            if (isOpenBlockerStatus(status)) for (const b of blocked) outside[b]++;
        }
    }

    // 3. Order: blockers first. A cycle is cut by taking the first task left in input order.
    const order: number[] = [];
    const pos = new Array<number>(n).fill(-1);
    const indeg = preds.map((p) => p.length);
    const queue: number[] = [];
    for (let i = 0; i < n; i++) if (indeg[i] === 0) queue.push(i);
    let scan = 0;
    let head = 0;
    const place = (i: number) => {
        pos[i] = order.length;
        order.push(i);
        for (const s of succs[i]) if (--indeg[s] === 0 && pos[s] < 0) queue.push(s);
    };
    for (;;) {
        while (head < queue.length) {
            const i = queue[head++];
            if (pos[i] < 0) place(i);
        }
        while (scan < n && pos[scan] >= 0) scan++;
        if (scan >= n) break;
        place(scan);
    }

    // 4. Forward pass.
    const dur = new Array<number>(n);
    const due = new Array<number | null>(n);
    const from = new Array<number>(n);
    const end = new Array<number | null>(n).fill(null);
    const late = new Array<boolean>(n).fill(false);
    const nextDay = addWorkdays(today, 1);
    for (const i of order) {
        const t = rows.get(workItems[i]);
        const level = t?.effortLevel ?? "";
        dur[i] = Math.max(1, opts.effortDays[level] ?? opts.defaultEffortDays);
        due[i] = dayNumber(t?.dueDate);
        let start = today;
        let least = -Infinity;
        for (const p of preds[i]) {
            const pe = end[p];
            if (pe == null || pos[p] > pos[i]) continue; // unscheduled, or a back edge of a cycle
            start = Math.max(start, addWorkdays(pe, 1));
            least = Math.max(least, addWorkdays(pe, dur[i]));
        }
        const startDate = dayNumber(t?.startDate);
        if (startDate != null) start = Math.max(start, startDate);
        from[i] = nextWorkday(start);
        const d = due[i];
        if (d == null) {
            end[i] = opts.estimateUndated ? addWorkdays(from[i], dur[i] - 1) : null;
        } else if (d < today) {
            late[i] = true;
            end[i] = Math.max(nextDay, least);
        } else {
            end[i] = Math.max(d, least);
        }
    }

    // 5. Target, then the backward pass.
    const rootRow = rows.get(rootId);
    let target: number | null = null;
    let targetSource: TargetSource = "none";
    const rootDue = rootRow ? dayNumber(rootRow.dueDate) : null;
    const sprintEnd = dayNumber(opts.sprintEnd);
    let expected: number | null = null;
    for (let i = 0; i < n; i++) {
        const e = end[i];
        if (e != null && (expected == null || e > expected)) expected = e;
    }
    if (rootDue != null) {
        target = rootDue;
        targetSource = "rootDue";
    } else if (sprintEnd != null) {
        target = sprintEnd;
        targetSource = "sprintEnd";
    } else if (expected != null) {
        target = expected;
        targetSource = "latestDate";
    }

    const latest = new Array<number | null>(n).fill(null);
    if (target != null) {
        for (let k = n - 1; k >= 0; k--) {
            const i = order[k];
            let l = Math.min(target, capOf(workItems[i]));
            for (const s of succs[i]) {
                const sl = latest[s];
                if (sl == null || pos[s] < pos[i]) continue;
                l = Math.min(l, addWorkdays(sl, -dur[s]));
            }
            latest[i] = l;
        }
    }

    // 6. Output.
    const tasks: ScheduledTask[] = [];
    const byId = new Map<number, ScheduledTask>();
    for (const i of order) {
        const row = rows.get(workItems[i]);
        const e = end[i];
        const l = latest[i];
        const waitingOn = preds[i].map((p) => Number(workItems[p]));
        const status = (row?.status ?? "").toLowerCase();
        const scheduled = e != null;
        const out: ScheduledTask = {
            taskId: Number(workItems[i]),
            displayId: row?.displayId ?? null,
            title: row?.title ?? null,
            assigneeId: row?.assigneeId ?? null,
            effortDays: dur[i],
            start: scheduled ? isoOf(from[i]) : null,
            end: scheduled ? isoOf(e) : null,
            estimated: due[i] == null,
            late: late[i],
            latestEnd: l == null ? null : isoOf(l),
            spareDays: scheduled && l != null ? workdaysBetween(e, l) : null,
            group:
                OPEN_WAITING.has(status) || waitingOn.length > 0 || outside[i] > 0
                    ? "waiting"
                    : "now",
            waitingOn,
            outsideBlockers: outside[i],
        };
        tasks.push(out);
        byId.set(out.taskId, out);
    }

    // 7. Load: each task's days of work on the working days it may occupy (`workloadSpread`).
    const load = new Map<string, Map<string, number>>();
    for (const task of tasks) {
        const spread = workloadSpread(task);
        if (!spread) continue;
        const key = task.assigneeId ?? NO_ASSIGNEE;
        let perDay = load.get(key);
        if (!perDay) load.set(key, (perDay = new Map()));
        for (const d of spread.days) perDay.set(d, (perDay.get(d) ?? 0) + spread.perDay);
    }

    return {
        today: todayIso,
        options: opts,
        tasks,
        byId,
        target: target == null ? null : isoOf(target),
        targetSource,
        expectedFinish: expected == null ? null : isoOf(expected),
        load,
    };
};

/** Working days (Monday to Friday) from day `a` to day `b`, both YYYY-MM-DD; negative when `b`
 *  is the earlier. Null when either is not a date. The same count `spareDays` uses. */
export const workdaysBetweenIso = (a: string | null, b: string | null): number | null => {
    const from = dayNumber(a);
    const to = dayNumber(b);
    return from == null || to == null ? null : workdaysBetween(from, to);
};
