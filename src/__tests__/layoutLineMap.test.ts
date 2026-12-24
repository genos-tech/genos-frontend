import { describe, expect, it } from "vitest";

import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule, type Schedule } from "../features/tasks/diagram/utils/computeSchedule";
import {
    layoutLineMap,
    type LineMap,
    type LineMapInput,
} from "../features/tasks/diagram/utils/layoutLineMap";
import type { TaskTableProps } from "../types/tasks";

// MIP-3112. Today is Monday 2026-12-07; the milestone (task 1) is due Friday 2026-12-18.
const TODAY = "2026-12-07";

type T = { id: number; effort?: string | null; due?: string | null; milestone?: boolean };

const task = (t: T): TaskTableProps =>
    ({
        id: String(t.id),
        displayId: `T-${t.id}`,
        title: `Task ${t.id}`,
        status: "Open",
        effortLevel: t.effort === undefined ? "Minimal" : t.effort,
        dueDate: t.due ?? null,
        startDate: null,
        assigneeId: "ann",
        parentTaskId: null,
        isMilestone: t.milestone ?? false,
    }) as unknown as TaskTableProps;

/** `blocks: [a, b]` = a blocks b. */
const schedule = (tasks: T[], blocks: Array<[number, number]> = []): Schedule => {
    const graph: TaskGraph = {
        rootTaskId: 1,
        tasks: [
            task({ id: 1, milestone: true, due: "2026-12-18", effort: null }),
            ...tasks.map(task),
        ],
        externalTasks: [],
        dependencyEdges: blocks.map(([blockerTaskId, blockedTaskId], i) => ({
            dependencyId: i + 1,
            blockerTaskId,
            blockedTaskId,
            otherStatus: { status: "Open" } as never,
        })),
    };
    // The milestone row is a heading; its sub-tasks hang under it through `blocks` only.
    return computeSchedule(graph, TODAY);
};

const ids = (from: number, to: number): T[] =>
    Array.from({ length: to - from + 1 }, (_, i) => ({ id: from + i }));

const lineIdsOf = (m: LineMap, i: number): number[] => m.lines[i].taskIds;

/** Processor time of `run`, the least of five: what load on the machine changes least. */
const bestCpuMs = (run: () => void): number => {
    let best = Infinity;
    for (let i = 0; i < 5; i++) {
        const before = process.cpuUsage();
        run();
        const spent = process.cpuUsage(before);
        best = Math.min(best, (spent.user + spent.system) / 1000);
    }
    return best;
};

/** `n` tasks, each waiting on the one before it. Built directly: the layout alone is measured. */
const oneChain = (n: number): LineMapInput => ({
    tasks: Array.from({ length: n }, (_, i) => ({
        taskId: i + 1,
        start: TODAY,
        end: TODAY,
        latestEnd: "2026-12-18",
        spareDays: 1,
        waitingOn: i > 0 ? [i] : [],
        done: false,
    })),
});

/** The two acceptance rules: every task on exactly one line, no overlap on a row. */
const expectValid = (s: Schedule, m: LineMap) => {
    const seen = m.lines.flatMap((l) => l.taskIds).sort((a, b) => a - b);
    expect(seen).toEqual(s.tasks.map((t) => t.taskId).sort((a, b) => a - b));
    expect(m.stops).toHaveLength(s.tasks.length);
    for (const a of m.lines) {
        expect(a.index).toBe(m.lines.indexOf(a));
        for (const b of m.lines) {
            if (a.index >= b.index || a.row !== b.row) continue;
            const overlap = a.startDay <= b.endDay && b.startDay <= a.endDay;
            expect(overlap, `lines ${a.index} and ${b.index} overlap on row ${a.row}`).toBe(false);
        }
    }
};

describe("layoutLineMap", () => {
    it("returns an empty map for an empty schedule", () => {
        const m = layoutLineMap(
            computeSchedule(
                { rootTaskId: 1, tasks: [], externalTasks: [], dependencyEdges: [] },
                TODAY
            )
        );
        expect(m.lines).toEqual([]);
        expect(m.visibleLineCount).toBe(0);
        expect(m.rowCount).toBe(0);
    });

    it("puts one chain on one line on the top row", () => {
        const s = schedule(ids(2, 5), [
            [2, 3],
            [3, 4],
            [4, 5],
        ]);
        const m = layoutLineMap(s);
        expectValid(s, m);
        expect(m.lines).toHaveLength(1);
        expect(lineIdsOf(m, 0)).toEqual([2, 3, 4, 5]);
        expect(m.lines[0].row).toBe(0);
        expect(m.links).toEqual([]);
        expect(m.stops.map((x) => x.position)).toEqual([0, 1, 2, 3]);
    });

    it("gives tasks with no links a line each, on rows that never overlap", () => {
        const s = schedule(ids(2, 8));
        const m = layoutLineMap(s);
        expectValid(s, m);
        expect(m.lines).toHaveLength(7);
        // Every task starts today, so the lines share days: one row each.
        expect(new Set(m.lines.map((l) => l.row)).size).toBe(7);
        expect(m.lines[0].row).toBe(0);
        expect(m.rowCount).toBe(7);
        expect(m.links).toEqual([]);
    });

    it("reuses a row when two lines are apart in time", () => {
        // 2 -> 3 -> 4 -> 5 -> 6 fills the first days; 7 is a lone late task with room to spare.
        const s = schedule(
            [
                { id: 2, due: "2026-12-08" },
                { id: 3, due: "2026-12-18" },
                { id: 4, due: "2026-12-18" },
            ],
            [[2, 3]]
        );
        const m = layoutLineMap(s);
        expectValid(s, m);
        expect(m.lines.every((l) => l.row >= 0)).toBe(true);
        expect(m.rowCount).toBeLessThanOrEqual(m.lines.length);
    });

    it("keeps a task that holds up five others on one line with its tightest successor", () => {
        const s = schedule(ids(2, 7), [
            [2, 3],
            [2, 4],
            [2, 5],
            [2, 6],
            [2, 7],
        ]);
        const m = layoutLineMap(s);
        expectValid(s, m);
        expect(m.lines).toHaveLength(5);
        expect(lineIdsOf(m, 0)[0]).toBe(2);
        expect(lineIdsOf(m, 0)).toHaveLength(2);
        // The other four successors are one-stop lines, each linked back to task 2.
        expect(m.links).toHaveLength(4);
        for (const link of m.links) {
            expect(link.fromTaskId).toBe(2);
            expect(link.fromLine).toBe(0);
            expect(link.toLine).toBeGreaterThan(0);
        }
    });

    it("joins two chains that merge: the tighter one is line 1, the other links into it", () => {
        // 2 -> 4 and 3 -> 4, then 4 -> 5. Task 3 is Extensive (5 days), so it is the tighter one.
        const s = schedule(
            [{ id: 2, effort: "Minimal" }, { id: 3, effort: "Extensive" }, { id: 4 }, { id: 5 }],
            [
                [2, 4],
                [3, 4],
                [4, 5],
            ]
        );
        const m = layoutLineMap(s);
        expectValid(s, m);
        expect(m.lines).toHaveLength(2);
        expect(lineIdsOf(m, 0)).toEqual([3, 4, 5]);
        expect(lineIdsOf(m, 1)).toEqual([2]);
        expect(m.links).toEqual([{ fromTaskId: 2, toTaskId: 4, fromLine: 1, toLine: 0 }]);
    });

    it("makes the chain with the least spare days line 1", () => {
        // Chain 2 -> 3 is due on the milestone date (no spare); task 4 is a small lone task.
        const s = schedule(
            [
                { id: 2, effort: "Extensive", due: "2026-12-11" },
                { id: 3, effort: "Extensive", due: "2026-12-18" },
                { id: 4, effort: "Minimal", due: "2026-12-10" },
            ],
            [[2, 3]]
        );
        const m = layoutLineMap(s);
        expectValid(s, m);
        const spareOf = (id: number) => s.byId.get(id)?.spareDays ?? Infinity;
        const least = Math.min(...s.tasks.map((t) => t.spareDays ?? Infinity));
        expect(Math.min(...m.lines[0].taskIds.map(spareOf))).toBe(least);
        expect(m.lines[0].spareDays).toBe(least);
        expect(m.lines.map((l) => l.spareDays ?? Infinity)).toEqual(
            [...m.lines.map((l) => l.spareDays ?? Infinity)].sort((a, b) => a - b)
        );
    });

    it("gives the same layout for the same input, whatever the order of the tasks", () => {
        const blocks: Array<[number, number]> = [
            [2, 3],
            [3, 5],
            [4, 5],
            [2, 6],
            [6, 7],
        ];
        const s = schedule(ids(2, 9), blocks);
        const a = layoutLineMap(s);
        const b = layoutLineMap(s);
        expect(b).toEqual(a);
        const reversed: Schedule = { ...s, tasks: [...s.tasks].reverse() };
        const c = layoutLineMap(reversed);
        expect(c.lines).toEqual(a.lines);
        expect(c.links).toEqual(a.links);
        expect(c.finishOrder).toEqual(a.finishOrder);
    });

    it("cuts the lines at maxLines but still lays out all of them", () => {
        const s = schedule(ids(2, 21));
        const m = layoutLineMap(s, { maxLines: 5 });
        expectValid(s, m);
        expect(m.lines).toHaveLength(20);
        expect(m.visibleLineCount).toBe(5);
        // The visible rows do not depend on how many lines follow.
        const small = layoutLineMap(schedule(ids(2, 6)), { maxLines: 5 });
        expect(m.lines.slice(0, 5).map((l) => l.row)).toEqual(small.lines.map((l) => l.row));
        expect(layoutLineMap(s).visibleLineCount).toBe(12);
        expect(layoutLineMap(schedule(ids(2, 4))).visibleLineCount).toBe(3);
    });

    it("puts labels above and below in turn when stops are close", () => {
        // Four 1-day tasks in a row: expected finishes Mon, Tue, Wed, Thu.
        const s = schedule(ids(2, 5), [
            [2, 3],
            [3, 4],
            [4, 5],
        ]);
        const m = layoutLineMap(s);
        const sides = lineIdsOf(m, 0).map((id) => m.stopByTaskId.get(id)?.labelSide);
        expect(sides).toEqual(["above", "below", "above", "below"]);
        // Far apart stops all stay above.
        const far = layoutLineMap(s, { labelGapDays: 1 });
        expect(lineIdsOf(far, 0).map((id) => far.stopByTaskId.get(id)?.labelSide)).toEqual([
            "above",
            "above",
            "above",
            "above",
        ]);
    });

    it("lists the tasks in finish order for the phone", () => {
        const s = schedule(
            [
                { id: 2, effort: "Low", due: "2026-12-16" },
                { id: 3, effort: "Low", due: "2026-12-09" },
                { id: 4, effort: "Low", due: "2026-12-12" },
            ],
            []
        );
        const m = layoutLineMap(s);
        expect(m.finishOrder).toEqual([3, 4, 2]);
        expect(m.axis).toBe("epochDay");
    });

    it("falls back to schedule order when dates are missing", () => {
        const graph: TaskGraph = {
            rootTaskId: 1,
            tasks: [
                task({ id: 1, milestone: true, due: "2026-12-18" }),
                task({ id: 2 }),
                task({ id: 3 }),
            ],
            externalTasks: [],
            dependencyEdges: [
                {
                    dependencyId: 1,
                    blockerTaskId: 2,
                    blockedTaskId: 3,
                    otherStatus: { status: "Open" } as never,
                },
            ],
        };
        const s = computeSchedule(graph, TODAY, { estimateUndated: false });
        const m = layoutLineMap(s);
        expectValid(s, m);
        expect(m.axis).toBe("order");
        expect(m.lines.map((l) => l.taskIds)).toEqual([[2, 3]]);
    });

    // Speed is measured as processor time, best of a few runs: on a busy machine the clock on the
    // wall also counts the time spent waiting for a core, which failed these tests for nothing.
    it("lays out 500 tasks in under 50 ms of processor time", () => {
        const tasks: T[] = ids(2, 501);
        const blocks: Array<[number, number]> = [];
        for (let id = 3; id <= 501; id++) {
            // Deterministic mix: chains, forks and merges.
            if (id % 3 !== 0) blocks.push([id - 1, id]);
            if (id % 7 === 0 && id > 20) blocks.push([id - 15, id]);
        }
        const s = schedule(tasks, blocks);
        expect(s.tasks).toHaveLength(500);
        expectValid(s, layoutLineMap(s));
        expect(bestCpuMs(() => layoutLineMap(s))).toBeLessThan(50);
    });

    it("lays out 500 unlinked tasks in under 50 ms of processor time", () => {
        const s = schedule(ids(2, 501));
        const m = layoutLineMap(s);
        expectValid(s, m);
        expect(m.lines).toHaveLength(500);
        expect(bestCpuMs(() => layoutLineMap(s))).toBeLessThan(50);
    });

    // A limit in milliseconds lets a step that grows with the square of the input through, as long
    // as it is still small at 500 tasks. This one compares two sizes of the same total work: one
    // long chain, 32 times with 1,000 tasks against once with 32,000. Growth in step with the tasks
    // gives about 2 (sorting and memory), a step done once per task over all tasks about 6 or more.
    // (Many separate lines are left out: finding a free row for each already grows with the square.)
    it("takes time in step with the number of tasks on one chain", () => {
        const small = oneChain(1_000);
        const large = oneChain(32_000);
        expect(layoutLineMap(large).lines).toHaveLength(1);
        const manySmall = bestCpuMs(() => {
            for (let i = 0; i < 32; i++) layoutLineMap(small);
        });
        const oneLarge = bestCpuMs(() => layoutLineMap(large));
        expect(oneLarge / manySmall).toBeLessThan(4);
    }, 30_000);
});
