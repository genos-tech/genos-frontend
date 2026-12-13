// Line map layout maths (MIP-3112, plan MIP-2961): which line and which row each open task sits
// on. Pure: reads the result of `computeSchedule` (MIP-3110), draws nothing, saves nothing.
//
// Rules, in short:
// - A LINE is an ordered chain of tasks, each waiting on the one before it.
// - Line 1: take the open task with the least spare days, follow its blockers back and what it
//   holds up forward, always the tightest one. Repeat with the tasks left over.
// - A line's span is its days plus its spare tail (up to the latest end that still meets the
//   target). Line 1 sits on row 0; every other line takes the first row from 1 on where its span
//   overlaps no line already there.
// - Labels of a line go above and below in turn when two stops are close.
// - Lines come ordered by tightness; the view shows the first `visibleLineCount` and the rest on
//   demand. Rows of the first lines never depend on the later ones.
// - Phone: the same rows become columns; `finishOrder` lists the tasks in finish order.
// - The same schedule always gives the same layout (ties end on the task id).

import type { ScheduledTask } from "./computeSchedule";

export type LabelSide = "above" | "below";

export type LineMapOptions = {
    /** Lines shown before "show the rest". The others are still laid out, after these. */
    maxLines: number;
    /** Two stops closer than this many days put their labels on opposite sides. */
    labelGapDays: number;
};

export const DEFAULT_LINE_MAP_OPTIONS: LineMapOptions = {
    maxLines: 12,
    labelGapDays: 2,
};

export type LineMapStop = {
    taskId: number;
    /** Index in `LineMap.lines`. */
    line: number;
    /** Place along the line, 0 = first. */
    position: number;
    /** Where the stop is drawn along the time axis (see `LineMap.axis`). */
    day: number;
    labelSide: LabelSide;
};

export type LineMapLine = {
    /** 0 = the tightest chain. Equals the index in `LineMap.lines`. */
    index: number;
    /** Tasks in order, each waiting on the one before it. */
    taskIds: number[];
    /** 0 = top row. */
    row: number;
    /** Least spare days of its tasks; null when none has any. */
    spareDays: number | null;
    /** First day of the span and last day including the spare tail (see `LineMap.axis`). */
    startDay: number;
    endDay: number;
};

export type LineMapLink = {
    /** The blocker. */
    fromTaskId: number;
    /** The task that waits. */
    toTaskId: number;
    fromLine: number;
    toLine: number;
};

export type LineMap = {
    /** Ordered by tightness. All of them, visible or not. */
    lines: LineMapLine[];
    /** Lines `0 .. visibleLineCount - 1` are shown at first. */
    visibleLineCount: number;
    /** The number of rows used. */
    rowCount: number;
    stops: LineMapStop[];
    stopByTaskId: Map<number, LineMapStop>;
    /** Links between two different lines. Links inside a line are the line itself. */
    links: LineMapLink[];
    /** Task ids in finish order, for the phone view. */
    finishOrder: number[];
    /**
     * What `day` and `startDay`/`endDay` are: `epochDay` = days since 1970-01-01 (every task has
     * dates), `order` = place in the schedule (when `estimateUndated` was off and dates are missing).
     */
    axis: "epochDay" | "order";
};

const MS_PER_DAY = 86_400_000;

const dayOf = (iso: string | null): number | null => {
    if (iso == null) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    if (!m) return null;
    return Math.round(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / MS_PER_DAY);
};

const EMPTY: LineMap = {
    lines: [],
    visibleLineCount: 0,
    rowCount: 0,
    stops: [],
    stopByTaskId: new Map(),
    links: [],
    finishOrder: [],
    axis: "epochDay",
};

/** All the layout reads of a schedule, so a project's milestones can be laid out too (MIP-3138). */
export type LineMapInput = {
    tasks: ReadonlyArray<
        Pick<
            ScheduledTask,
            "taskId" | "start" | "end" | "latestEnd" | "spareDays" | "waitingOn" | "done"
        > &
            Partial<Pick<ScheduledTask, "overlapping">>
    >;
};

export const layoutLineMap = (
    schedule: LineMapInput,
    options: Partial<LineMapOptions> = {}
): LineMap => {
    const opts: LineMapOptions = { ...DEFAULT_LINE_MAP_OPTIONS, ...options };
    const tasks = schedule.tasks;
    if (tasks.length === 0) return { ...EMPTY, stopByTaskId: new Map() };

    // Work on indexes in a canonical order (task id), so the order of `schedule.tasks` never matters.
    const sorted = [...tasks].sort((a, b) => a.taskId - b.taskId);
    const idx = new Map<number, number>();
    sorted.forEach((t, i) => idx.set(t.taskId, i));
    const n = sorted.length;

    // Time axis: real days when every task has them, else the place in the schedule.
    const startD = new Array<number>(n);
    const endD = new Array<number>(n);
    const tailD = new Array<number>(n);
    let useDates = true;
    for (const t of sorted) {
        if (dayOf(t.start) == null || dayOf(t.end) == null) {
            useDates = false;
            break;
        }
    }
    if (useDates) {
        for (let i = 0; i < n; i++) {
            const t = sorted[i];
            startD[i] = dayOf(t.start) as number;
            endD[i] = dayOf(t.end) as number;
            tailD[i] = Math.max(endD[i], dayOf(t.latestEnd) ?? endD[i]);
        }
    } else {
        const place = new Map<number, number>();
        tasks.forEach((t, i) => place.set(t.taskId, i));
        for (let i = 0; i < n; i++) {
            const p = place.get(sorted[i].taskId) as number;
            startD[i] = endD[i] = tailD[i] = p;
        }
    }

    // Links, keeping only blockers that are in the schedule.
    const preds: number[][] = Array.from({ length: n }, () => []);
    const succs: number[][] = Array.from({ length: n }, () => []);
    for (let i = 0; i < n; i++) {
        for (const id of sorted[i].waitingOn) {
            const p = idx.get(id);
            if (p == null || p === i) continue;
            preds[i].push(p);
            succs[p].push(i);
        }
    }

    // A line runs forward in time: a task that starts before its blocker ends (the person's own
    // dates, MIP-3227) goes on another line, joined by a link.
    const runs = sorted.map((t) => new Set((t.overlapping ?? []).map((id) => idx.get(id))));
    const chainPreds = preds.map((list, i) => list.filter((p) => !runs[i].has(p)));
    const chainSuccs = succs.map((list, i) => list.filter((s) => !runs[s].has(i)));

    // Tightest first: least spare days (none = last), then earliest finish, then id.
    const spare = (i: number): number => sorted[i].spareDays ?? Infinity;
    const tighter = (a: number, b: number): boolean => {
        // Closed tasks come after all open work: they never start a line or take its tasks.
        if (!sorted[a].done !== !sorted[b].done) return !sorted[a].done;
        const sa = spare(a);
        const sb = spare(b);
        if (sa !== sb) return sa < sb;
        if (endD[a] !== endD[b]) return endD[a] < endD[b];
        return a < b; // `sorted` is in id order
    };
    const seeds = Array.from({ length: n }, (_, i) => i).sort((a, b) =>
        tighter(a, b) ? -1 : tighter(b, a) ? 1 : 0
    );

    // 1. Lines.
    const lineOf = new Array<number>(n).fill(-1);
    const chains: number[][] = [];
    const tightest = (candidates: number[]): number => {
        let best = -1;
        for (const c of candidates) {
            if (lineOf[c] >= 0) continue;
            if (best < 0 || tighter(c, best)) best = c;
        }
        return best;
    };
    for (const seed of seeds) {
        if (lineOf[seed] >= 0) continue;
        const line = chains.length;
        lineOf[seed] = line;
        const back: number[] = [];
        for (let cur = tightest(chainPreds[seed]); cur >= 0; cur = tightest(chainPreds[cur])) {
            lineOf[cur] = line;
            back.push(cur);
        }
        const chain = back.reverse();
        chain.push(seed);
        for (let cur = tightest(chainSuccs[seed]); cur >= 0; cur = tightest(chainSuccs[cur])) {
            lineOf[cur] = line;
            chain.push(cur);
        }
        chains.push(chain);
    }

    // 2. Rows: line 1 on row 0, the others on the first row from 1 where their span is free.
    const rows: Array<Array<[number, number]>> = [];
    const lines: LineMapLine[] = chains.map((chain, index) => {
        const last = chain[chain.length - 1];
        // A start a person set can reach back before the first task of the chain.
        const startDay = Math.min(...chain.map((i) => startD[i]));
        const endDay = tailD[last];
        let least = Infinity;
        for (const i of chain) least = Math.min(least, spare(i));
        let row = 0;
        if (index > 0) {
            row = 1;
            while (rows[row]?.some(([s, e]) => startDay <= e && s <= endDay)) row++;
        }
        (rows[row] ??= []).push([startDay, endDay]);
        return {
            index,
            taskIds: chain.map((i) => sorted[i].taskId),
            row,
            spareDays: Number.isFinite(least) ? least : null,
            startDay,
            endDay,
        };
    });

    // 3. Stops and label sides.
    const stops: LineMapStop[] = [];
    const stopByTaskId = new Map<number, LineMapStop>();
    chains.forEach((chain, line) => {
        let prev: LineMapStop | null = null;
        chain.forEach((i, position) => {
            const day = endD[i];
            const labelSide: LabelSide =
                prev && day - prev.day < opts.labelGapDays
                    ? prev.labelSide === "above"
                        ? "below"
                        : "above"
                    : "above";
            const stop: LineMapStop = { taskId: sorted[i].taskId, line, position, day, labelSide };
            stops.push(stop);
            stopByTaskId.set(stop.taskId, stop);
            prev = stop;
        });
    });

    // 4. Links between lines.
    const links: LineMapLink[] = [];
    for (let to = 0; to < n; to++) {
        for (const from of [...preds[to]].sort((a, b) => a - b)) {
            if (lineOf[from] === lineOf[to]) continue;
            links.push({
                fromTaskId: sorted[from].taskId,
                toTaskId: sorted[to].taskId,
                fromLine: lineOf[from],
                toLine: lineOf[to],
            });
        }
    }

    // 5. Finish order for the phone: expected finish, then the tighter task, then id.
    const finishOrder = Array.from({ length: n }, (_, i) => i)
        .sort((a, b) => endD[a] - endD[b] || (tighter(a, b) ? -1 : tighter(b, a) ? 1 : 0))
        .map((i) => sorted[i].taskId);

    return {
        lines,
        visibleLineCount: Math.min(Math.max(0, Math.floor(opts.maxLines)), lines.length),
        rowCount: rows.length,
        stops,
        stopByTaskId,
        links,
        finishOrder,
        axis: useDates ? "epochDay" : "order",
    };
};
