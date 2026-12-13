// Schedule maths for the task graph (MIP-3110, plan MIP-2961): the numbers the schedule views
// (Runway, Line map) draw, worked out from a loaded `TaskGraph`. Pure: no React, no
// network, nothing saved. Worked-out dates are only ever drawn, never written to a task.
//
// Rules, in short:
// - A WORK ITEM is an open task with no open sub-task. A parent is a heading: a link to or from
//   it applies to its open work items, and its due date caps how late they may end.
// - Days are the project's working days (`workingDays.ts`); a due date may fall on any day.
//   Days of work come from the effort level (`effortDays`), except where a person set both a
//   start and a due date (MIP-3227): the working days between them are then the task's span.
// - Forward pass: a dated task ends on its due date, or later when a blocker ends late; a late
//   task is expected the next working day at the earliest; an undated task (`estimateUndated`)
//   starts today or after its last blocker and takes its days of work.
// - A span keeps the dates the person set: a blocker that ends inside it is an overlap, and only
//   one that leaves no working day before the due date pushes the finish.
// - Late: the due date has passed, a blocker pushes the finish past it, or the start is after it.
// - Backward pass: from the target (the root's due date, else the sprint end, else the latest
//   expected date). Spare days = latest end - expected end, in working days.
// - A late task has no spare days: its latest end is also no later than its own due date, so it
//   shows days over. What it waits on is still measured against the target.
// - A blocker outside the graph makes a task wait but adds no days.
// - What blocks the ROOT from outside blocks the whole, not each task in it: it is said once
//   (`rootBlockerIds`) and leaves every task its own group, as the task's own page has it.
// - A cycle in bad data is cut at the task met first, so the pass always ends.

import { parseCalendarDate } from "../../../../utils/calendarDate";
import { isOpenBlockerStatus } from "../../utils/blockerStatus";
import { effectiveStatusOf, selectAncestorVerdicts } from "../../utils/closedByAncestor";
import type { TaskGraph } from "../types";
import { cleanWorkingDays, workCalendar, type WorkingDays } from "./workingDays";

export type ScheduleOptions = {
    /** Days of work per effort level (`Minimal` ... `Extensive`). */
    effortDays: Readonly<Record<string, number>>;
    /** Days of work when no effort is set, or the level is not in `effortDays`. */
    defaultEffortDays: number;
    /** Work out a date for tasks without a due date (drawn dashed). Off: they get no dates. */
    estimateUndated: boolean;
    /** End of the root's sprint (YYYY-MM-DD): the target when the root has no due date. */
    sprintEnd?: string | null;
    /** The project's working days; the graph's own when not given (MIP-3182). */
    workingDays?: WorkingDays;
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
    /** Days of work: from the effort level, or the working days of the span a person set. */
    effortDays: number;
    /** The saved start date, else the earliest day the work can start (YYYY-MM-DD). Null when
     *  undated and `estimateUndated` is off. */
    start: string | null;
    /** The start date a person set (YYYY-MM-DD), null when none. */
    savedStart?: string | null;
    /** Start and due are both set, in order: they are the work span, not an estimate. */
    span?: boolean;
    /** Ids of the work items that still end on or after the span's start. */
    overlapping?: number[];
    /** The last day one of them ends (YYYY-MM-DD). */
    overlapUntil?: string | null;
    /** What it waits on finishes too late for the due date. */
    pushed?: boolean;
    /** The saved start date is after the due date. */
    startsAfterDue?: boolean;
    /** Expected finish (YYYY-MM-DD). Null when undated and `estimateUndated` is off. */
    end: string | null;
    /** No due date: `start` and `end` are worked out, not set by anyone. */
    estimated: boolean;
    /** It cannot finish by its due date: the date has passed, `pushed`, or `startsAfterDue`.
     *  `spareDays` is then below zero. */
    late: boolean;
    /** The due date itself has passed. */
    overdue?: boolean;
    /** Latest end that still meets the target (a late task: and its own due date). Null when
     *  there is neither. */
    latestEnd: string | null;
    /** Working days between expected end and latest end; negative = over. Null without dates. */
    spareDays: number | null;
    /** `now`: Open or WIP with no open blocker. `waiting`: Pending, Blocked or has an open blocker. */
    group: ScheduleGroup;
    /** Ids of the open work items in this graph that block it. */
    waitingOn: number[];
    /** Open blockers outside this graph: they hold the task back and add no days. */
    outsideBlockers: number;
    /** Ids of those blockers. */
    outsideBlockerIds?: number[];
    /** Ids of the open tasks outside this graph that wait on this one. */
    outsideHeldUpIds?: number[];
    /** A closed task, added by a view for its drawing only (MIP-3150). */
    done?: boolean;
};

export type Schedule = {
    /** The day the schedule was worked out for (YYYY-MM-DD). */
    today?: string;
    /** The working days it was worked out in. */
    workingDays?: WorkingDays;
    /** Open work items in dependency order (blockers first). */
    tasks: ScheduledTask[];
    byId: Map<number, ScheduledTask>;
    /** The date spare days count back from (YYYY-MM-DD), null when there is no open work. */
    target: string | null;
    targetSource: TargetSource;
    /** The latest expected finish over all work items. */
    expectedFinish: string | null;
    /** Open blockers of the root itself, outside this graph. */
    rootBlockerIds?: number[];
    /** The root's own saved start date (YYYY-MM-DD): a milestone's, or the graph's top task's. */
    rootStart?: string | null;
};

// ---- epoch day numbers (days since 1970-01-01, UTC, no time zone); the working-day
// arithmetic on them is in `workingDays.ts` ----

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

// ---- the schedule ----

const OPEN_WAITING = new Set(["pending", "blocked"]);

export const computeSchedule = (
    graph: TaskGraph,
    todayIso: string,
    options: Partial<ScheduleOptions> = {}
): Schedule => {
    const opts: ScheduleOptions = { ...DEFAULT_SCHEDULE_OPTIONS, ...options };
    const empty: Schedule = {
        tasks: [],
        byId: new Map(),
        target: null,
        targetSource: "none",
        expectedFinish: null,
    };
    const today = dayNumber(todayIso);
    if (today == null) return empty;
    const workingDays = cleanWorkingDays(opts.workingDays ?? graph.workingDays);
    const calendar = workCalendar(workingDays);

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
    const outside: number[][] = Array.from({ length: n }, () => []);
    const outsideDown: number[][] = Array.from({ length: n }, () => []);
    const rootBlockers: number[] = [];
    const ofWholeGraph = (key: string) => key === rootId && isHeading(rootId);
    const edgeSeen = new Set<number>();
    const addOnce = (list: number[], id: number) => {
        if (!list.includes(id)) list.push(id);
    };
    for (const e of graph.dependencyEdges) {
        const blockedKey = String(e.blockedTaskId);
        const blockerKey = String(e.blockerTaskId);
        if (!rows.has(blockedKey)) {
            // The blocked side is a ghost: nothing to schedule, only noted on its blockers.
            if (ofWholeGraph(blockerKey)) continue;
            if (rows.has(blockerKey) && isOpenBlockerStatus(e.otherStatus?.status))
                for (const a of leavesOf(blockerKey)) addOnce(outsideDown[a], Number(blockedKey));
            continue;
        }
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
            if (!isOpenBlockerStatus(status)) continue;
            if (ofWholeGraph(blockedKey)) addOnce(rootBlockers, Number(blockerKey));
            else for (const b of blocked) addOnce(outside[b], Number(blockerKey));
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
    // The working days a task still needs after what it waits on: all of them, but for a span
    // the person set, one (the rest may run beside its blocker; only they know).
    const need = new Array<number>(n);
    const saved = new Array<number | null>(n).fill(null);
    const span = new Array<boolean>(n).fill(false);
    const pushed = new Array<boolean>(n).fill(false);
    const inverted = new Array<boolean>(n).fill(false);
    const nextDay = calendar.add(today, 1);
    for (const i of order) {
        const t = rows.get(workItems[i]);
        const level = t?.effortLevel ?? "";
        const s = dayNumber(t?.startDate);
        const d = dayNumber(t?.dueDate);
        due[i] = d;
        saved[i] = s;
        span[i] = s != null && d != null && s <= d;
        inverted[i] = s != null && d != null && s > d;
        dur[i] = span[i]
            ? Math.max(1, calendar.spare(calendar.add(s!, -1), d!))
            : Math.max(1, opts.effortDays[level] ?? opts.defaultEffortDays);
        need[i] = span[i] ? 1 : dur[i];
        let start = today;
        let least = -Infinity;
        for (const p of preds[i]) {
            const pe = end[p];
            if (pe == null || pos[p] > pos[i]) continue; // unscheduled, or a back edge of a cycle
            start = Math.max(start, calendar.add(pe, 1));
            least = Math.max(least, calendar.add(pe, need[i]));
        }
        if (s != null) start = Math.max(start, s);
        from[i] = calendar.next(start);
        if (d == null) {
            end[i] = opts.estimateUndated ? calendar.add(from[i], dur[i] - 1) : null;
        } else if (inverted[i]) {
            late[i] = true;
            end[i] = Math.max(calendar.add(from[i], dur[i] - 1), least);
        } else if (d < today) {
            late[i] = true;
            end[i] = Math.max(nextDay, least);
            pushed[i] = least > d;
        } else {
            end[i] = Math.max(d, least);
            pushed[i] = least > d;
            late[i] = pushed[i];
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
                // Its days of work are working days: a successor due on a day off does the
                // last of them on the working day before.
                l = Math.min(l, calendar.add(calendar.previous(sl), -need[s]));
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
        let l = latest[i];
        // Never "Late" and spare at once. Applied here only, so blockers keep their own figures.
        const d = due[i];
        if (late[i] && d != null) l = l == null ? d : Math.min(l, d);
        const waitingOn = preds[i].map((p) => Number(workItems[p]));
        const status = (row?.status ?? "").toLowerCase();
        const scheduled = e != null;
        // The start a person set is the start shown, also in the past.
        const first = !scheduled ? null : saved[i] != null && saved[i]! <= e ? saved[i]! : from[i];
        const overlapping =
            saved[i] != null && !inverted[i]
                ? preds[i].filter((p) => pos[p] < pos[i] && (end[p] ?? -Infinity) >= saved[i]!)
                : [];
        const overlapEnd = Math.max(...overlapping.map((p) => end[p]!));
        const out: ScheduledTask = {
            taskId: Number(workItems[i]),
            displayId: row?.displayId ?? null,
            title: row?.title ?? null,
            assigneeId: row?.assigneeId ?? null,
            effortDays: dur[i],
            start: first == null ? null : isoOf(first),
            savedStart: saved[i] == null ? null : isoOf(saved[i]!),
            span: span[i],
            overlapping: overlapping.map((p) => Number(workItems[p])),
            overlapUntil: overlapping.length ? isoOf(overlapEnd) : null,
            pushed: pushed[i],
            startsAfterDue: inverted[i],
            end: scheduled ? isoOf(e) : null,
            estimated: due[i] == null,
            late: late[i],
            overdue: due[i] != null && due[i]! < today,
            latestEnd: l == null ? null : isoOf(l),
            spareDays: scheduled && l != null ? calendar.spare(e, l) : null,
            group:
                OPEN_WAITING.has(status) || waitingOn.length > 0 || outside[i].length > 0
                    ? "waiting"
                    : "now",
            waitingOn,
            outsideBlockers: outside[i].length,
            outsideBlockerIds: outside[i],
            outsideHeldUpIds: outsideDown[i],
        };
        tasks.push(out);
        byId.set(out.taskId, out);
    }

    return {
        today: todayIso,
        workingDays,
        tasks,
        byId,
        target: target == null ? null : isoOf(target),
        targetSource,
        expectedFinish: expected == null ? null : isoOf(expected),
        rootBlockerIds: rootBlockers,
        rootStart: rootRow?.startDate ? rootRow.startDate.slice(0, 10) : null,
    };
};

/** The days a task is worked on, as day numbers: its days of work up to its finish, and not
 *  before it can start. Null without dates. */
export const workSpan = (
    task: ScheduledTask,
    workingDays?: WorkingDays
): [number, number] | null => {
    const start = dayNumber(task.start);
    const end = dayNumber(task.end);
    if (start == null || end == null) return null;
    if (task.span) return [start, end];
    // A due date can fall on a day off: that day is not one of the days of work.
    const calendar = workCalendar(workingDays);
    const first = calendar.add(
        end,
        calendar.isWorkday(end) ? 1 - task.effortDays : -task.effortDays
    );
    return [Math.min(end, Math.max(start, first)), end];
};

/** Working days from day `a` to day `b`, both YYYY-MM-DD; negative when `b` is the earlier.
 *  Null when either is not a date. The same count `spareDays` uses. */
export const workdaysBetweenIso = (
    a: string | null,
    b: string | null,
    workingDays?: WorkingDays
): number | null => {
    const from = dayNumber(a);
    const to = dayNumber(b);
    return from == null || to == null ? null : workCalendar(workingDays).spare(from, to);
};
