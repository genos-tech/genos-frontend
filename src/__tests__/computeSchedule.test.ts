import { afterEach, describe, expect, it } from "vitest";

import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule, type Schedule } from "../features/tasks/diagram/utils/computeSchedule";
import type { TaskTableProps } from "../types/tasks";

// MIP-3110. Today is Monday 2026-12-07 in most tests; the milestone is due Friday 2026-12-18.
const TODAY = "2026-12-07";

type T = {
    id: number;
    status?: string;
    effort?: string | null;
    due?: string | null;
    start?: string | null;
    who?: string | null;
    parent?: number | null;
    milestone?: boolean;
    sprintId?: number | null;
};

const task = (t: T): TaskTableProps =>
    ({
        id: String(t.id),
        displayId: `T-${t.id}`,
        title: `Task ${t.id}`,
        status: t.status ?? "Open",
        effortLevel: t.effort === undefined ? "Minimal" : t.effort,
        dueDate: t.due ?? null,
        startDate: t.start ?? null,
        assigneeId: t.who === undefined ? "ann" : t.who,
        parentTaskId: t.parent == null ? null : String(t.parent),
        isMilestone: t.milestone ?? false,
    }) as unknown as TaskTableProps;

/** `blocks: [a, b]` = a blocks b. */
const graph = (tasks: T[], blocks: Array<[number, number]> = [], rootTaskId = 1): TaskGraph => {
    const status = (id: number) => tasks.find((t) => t.id === id)?.status ?? "Open";
    return {
        rootTaskId,
        tasks: tasks.map(task),
        externalTasks: [],
        dependencyEdges: blocks.map(([blockerTaskId, blockedTaskId], i) => ({
            dependencyId: i + 1,
            blockerTaskId,
            blockedTaskId,
            otherStatus: { status: status(blockerTaskId) } as never,
        })),
    };
};

const root = (due: string | null = "2026-12-18"): T => ({
    id: 1,
    milestone: true,
    due,
    effort: null,
    who: null,
});

const at = (s: Schedule, id: number) => {
    const t = s.byId.get(id);
    if (!t) throw new Error(`task ${id} not scheduled`);
    return t;
};

// The 12 tasks of the plan drawing "Plan drawings: schedule views in the task graph" (MIP-2961).
// [id, assignee, start, due, effort, status, blockers]
const RAW: Array<[number, string, string | null, string | null, string, string, number[]]> = [
    [41, "aiko", "11-30", "12-03", "Low", "Closed", []],
    [42, "ben", "12-01", "12-04", "Moderate", "Closed", []],
    [43, "aiko", "12-02", "12-04", "High", "WIP", []],
    [44, "aiko", "12-08", "12-10", "Moderate", "Open", [43]],
    [45, "ben", "12-07", "12-10", "High", "WIP", [42]],
    [46, "ben", "12-10", "12-14", "Moderate", "Open", [44, 45]],
    [47, "ben", "12-10", "12-11", "Low", "Open", [45]],
    [48, "ben", "12-15", "12-16", "Low", "Open", [46]],
    [49, "aiko", "12-14", "12-15", "Low", "Open", [41]],
    [50, "aiko", "12-15", "12-17", "Moderate", "Open", [46, 47]],
    [51, "aiko", null, null, "Low", "Open", []],
    [52, "aiko", "12-18", "12-18", "Minimal", "Open", [48, 49, 50]],
];

const example = (fewDates: boolean) => {
    const tasks: T[] = [root()];
    const blocks: Array<[number, number]> = [];
    for (const [id, who, start, due, effort, status, by] of RAW) {
        const keep = !fewDates || status === "Closed";
        tasks.push({
            id,
            who,
            effort,
            status,
            parent: 1,
            start: start && keep ? `2026-${start}` : null,
            due: due && (keep || id === 52 || id === 43) ? `2026-${due}` : null,
        });
        for (const b of by) blocks.push([b, id]);
    }
    return graph(tasks, blocks);
};

const dayOf = (iso: string) => iso.slice(5);
const summary = (s: Schedule) =>
    Object.fromEntries(
        s.tasks.map((t) => [
            t.taskId,
            {
                start: t.start,
                end: t.end,
                latest: t.latestEnd,
                spare: t.spareDays,
                est: t.estimated,
            },
        ])
    );

describe("computeSchedule: the 12-task drawing", () => {
    it("most tasks dated: the drawing's finishes, with start and due as the span (MIP-3227)", () => {
        const s = computeSchedule(example(false), TODAY);
        expect(s.target).toBe("2026-12-18");
        expect(s.targetSource).toBe("rootDue");
        expect(summary(s)).toEqual({
            43: {
                start: "2026-12-02",
                end: "2026-12-08",
                // Due 12-04, so late: over its own date, not 1 day spare as first drawn.
                latest: "2026-12-04",
                spare: -2,
                est: false,
            },
            44: {
                start: "2026-12-08",
                end: "2026-12-10",
                latest: "2026-12-15",
                spare: 3,
                est: false,
            },
            45: {
                start: "2026-12-07",
                end: "2026-12-10",
                latest: "2026-12-15",
                spare: 3,
                est: false,
            },
            46: {
                start: "2026-12-10",
                end: "2026-12-14",
                latest: "2026-12-16",
                spare: 2,
                est: false,
            },
            47: {
                start: "2026-12-10",
                end: "2026-12-11",
                latest: "2026-12-16",
                spare: 3,
                est: false,
            },
            48: {
                start: "2026-12-15",
                end: "2026-12-16",
                latest: "2026-12-17",
                spare: 1,
                est: false,
            },
            49: {
                start: "2026-12-14",
                end: "2026-12-15",
                latest: "2026-12-17",
                spare: 2,
                est: false,
            },
            50: {
                start: "2026-12-15",
                end: "2026-12-17",
                latest: "2026-12-17",
                spare: 0,
                est: false,
            },
            51: {
                start: "2026-12-07",
                end: "2026-12-07",
                latest: "2026-12-18",
                spare: 9,
                est: true,
            },
            52: {
                start: "2026-12-18",
                end: "2026-12-18",
                latest: "2026-12-18",
                spare: 0,
                est: false,
            },
        });
        expect(s.expectedFinish).toBe("2026-12-18");
    });

    it("almost no task dated: same numbers as the drawing", () => {
        const s = computeSchedule(example(true), TODAY);
        expect(summary(s)).toEqual({
            43: {
                start: "2026-12-07",
                end: "2026-12-08",
                // Due 12-04, so late: over its own date, not 1 day spare as first drawn.
                latest: "2026-12-04",
                spare: -2,
                est: false,
            },
            44: {
                start: "2026-12-09",
                end: "2026-12-10",
                latest: "2026-12-11",
                spare: 1,
                est: true,
            },
            45: {
                start: "2026-12-07",
                end: "2026-12-09",
                latest: "2026-12-11",
                spare: 2,
                est: true,
            },
            46: {
                start: "2026-12-11",
                end: "2026-12-14",
                latest: "2026-12-15",
                spare: 1,
                est: true,
            },
            47: {
                start: "2026-12-10",
                end: "2026-12-10",
                latest: "2026-12-15",
                spare: 3,
                est: true,
            },
            48: {
                start: "2026-12-15",
                end: "2026-12-15",
                latest: "2026-12-17",
                spare: 2,
                est: true,
            },
            49: {
                start: "2026-12-07",
                end: "2026-12-07",
                latest: "2026-12-17",
                spare: 8,
                est: true,
            },
            50: {
                start: "2026-12-15",
                end: "2026-12-16",
                latest: "2026-12-17",
                spare: 1,
                est: true,
            },
            51: {
                start: "2026-12-07",
                end: "2026-12-07",
                latest: "2026-12-18",
                spare: 9,
                est: true,
            },
            52: {
                start: "2026-12-17",
                end: "2026-12-18",
                latest: "2026-12-18",
                spare: 0,
                est: false,
            },
        });
    });
});

describe("computeSchedule: single rules", () => {
    it("a late task is expected the next working day, and is over its own due date", () => {
        const s = computeSchedule(
            graph([root(), { id: 2, parent: 1, due: "2026-12-01", effort: "Low" }]),
            TODAY
        );
        const t = at(s, 2);
        expect(t.late).toBe(true);
        expect(t.estimated).toBe(false);
        expect(t.end).toBe("2026-12-08");
        expect(t.latestEnd).toBe("2026-12-01");
        expect(t.spareDays).toBe(-5);
    });

    it("a task past its own due date has no spare days, however much room the milestone has", () => {
        const s = computeSchedule(
            graph(
                [
                    root(),
                    { id: 2, parent: 1, effort: "Low" },
                    { id: 3, parent: 1, due: "2026-12-04" },
                ],
                [[2, 3]]
            ),
            TODAY
        );
        expect(at(s, 3)).toMatchObject({ late: true, latestEnd: "2026-12-04", spareDays: -2 });
        // What it waits on is still measured against the milestone.
        expect(at(s, 2)).toMatchObject({ late: false, latestEnd: "2026-12-17", spareDays: 8 });
    });

    it("a late task that also misses the milestone shows the larger number of days over", () => {
        const s = computeSchedule(
            graph([root("2026-12-01"), { id: 2, parent: 1, due: "2026-12-04" }]),
            TODAY
        );
        expect(at(s, 2)).toMatchObject({ late: true, latestEnd: "2026-12-01", spareDays: -5 });
    });

    it("a late task on a Friday is expected on the Monday", () => {
        const s = computeSchedule(
            graph([root("2026-12-21"), { id: 2, parent: 1, due: "2026-12-01" }]),
            "2026-12-11"
        );
        expect(at(s, 2).end).toBe("2026-12-14");
    });

    it("an undated chain starts today and follows its blockers, Monday to Friday", () => {
        const s = computeSchedule(
            graph(
                [
                    root(null),
                    { id: 2, parent: 1, effort: "Moderate" },
                    { id: 3, parent: 1, effort: "Low" },
                ],
                [[2, 3]]
            ),
            "2026-12-11"
        );
        expect(at(s, 2)).toMatchObject({
            start: "2026-12-11",
            end: "2026-12-14",
            estimated: true,
        });
        expect(at(s, 3)).toMatchObject({
            start: "2026-12-15",
            end: "2026-12-15",
            estimated: true,
        });
    });

    it("a due date on a weekend ends on that day; spare days count working days only", () => {
        const s = computeSchedule(
            graph([root("2026-12-14"), { id: 2, parent: 1, due: "2026-12-12" }]),
            TODAY
        );
        expect(at(s, 2)).toMatchObject({
            end: "2026-12-12",
            latestEnd: "2026-12-14",
            spareDays: 1,
        });
    });

    it("a task starting on a weekend day (today is Saturday) moves to Monday", () => {
        const s = computeSchedule(graph([root(null), { id: 2, parent: 1 }]), "2026-12-12");
        expect(at(s, 2)).toMatchObject({ start: "2026-12-14", end: "2026-12-14" });
    });

    it("no root due date: the sprint end, else the latest date in the graph", () => {
        const g = graph(
            [
                root(null),
                { id: 2, parent: 1, effort: "Moderate" },
                { id: 3, parent: 1, effort: "Low" },
                { id: 4, parent: 1, effort: "Minimal" },
            ],
            [[2, 3]]
        );
        const latest = computeSchedule(g, TODAY);
        expect(latest.targetSource).toBe("latestDate");
        expect(latest.target).toBe("2026-12-09");
        expect(at(latest, 2).spareDays).toBe(0);
        expect(at(latest, 3).spareDays).toBe(0);
        expect(at(latest, 4).spareDays).toBe(2);

        const sprint = computeSchedule(g, TODAY, { sprintEnd: "2026-12-11" });
        expect(sprint.targetSource).toBe("sprintEnd");
        expect(sprint.target).toBe("2026-12-11");
        expect(at(sprint, 3).spareDays).toBe(2);
    });

    it("a parent is a heading: a link to it applies to its open sub-tasks, its due date caps them", () => {
        const s = computeSchedule(
            graph(
                [
                    root(),
                    { id: 2, parent: 1, effort: "Moderate" },
                    { id: 3, parent: 1, effort: "High", due: "2026-12-10" },
                    { id: 4, parent: 3, effort: "Low" },
                    { id: 5, parent: 3, effort: "Low", status: "Closed" },
                    { id: 6, parent: 3, effort: "Moderate" },
                ],
                [[2, 3]]
            ),
            TODAY
        );
        expect(s.byId.has(3)).toBe(false);
        expect(s.byId.has(5)).toBe(false);
        expect(at(s, 2)).toMatchObject({ start: "2026-12-07", end: "2026-12-08" });
        expect(at(s, 4)).toMatchObject({
            start: "2026-12-09",
            end: "2026-12-09",
            group: "waiting",
        });
        expect(at(s, 6)).toMatchObject({ start: "2026-12-09", end: "2026-12-10" });
        // The parent's own due date (Dec 10) caps both sub-tasks, not the milestone's Dec 18.
        expect(at(s, 6).latestEnd).toBe("2026-12-10");
        expect(at(s, 4).latestEnd).toBe("2026-12-10");
        expect(at(s, 2).latestEnd).toBe("2026-12-08");
    });

    it("a link from a parent to a task waits for all its open sub-tasks", () => {
        const s = computeSchedule(
            graph(
                [
                    root(),
                    { id: 2, parent: 1 },
                    { id: 3, parent: 2, effort: "Extensive" },
                    { id: 4, parent: 2, effort: "Low" },
                    { id: 5, parent: 1, effort: "Low" },
                ],
                [[2, 5]]
            ),
            TODAY
        );
        expect(at(s, 5).start).toBe("2026-12-14");
        expect(at(s, 5).waitingOn.sort()).toEqual([3, 4]);
    });

    it("an outside blocker makes the task wait but adds no days", () => {
        const g = graph([root(), { id: 2, parent: 1, effort: "Low" }]);
        g.dependencyEdges.push({
            dependencyId: 9,
            blockerTaskId: 999,
            blockedTaskId: 2,
            otherStatus: { status: "Open" } as never,
            blockerStatus: "Open",
        });
        const t = at(computeSchedule(g, TODAY), 2);
        expect(t).toMatchObject({
            group: "waiting",
            outsideBlockers: 1,
            start: "2026-12-07",
            end: "2026-12-07",
        });

        g.dependencyEdges[0].blockerStatus = "Closed";
        expect(at(computeSchedule(g, TODAY), 2)).toMatchObject({
            group: "now",
            outsideBlockers: 0,
        });
    });

    it("what blocks the root from outside is said once, and leaves its tasks free to start", () => {
        const g = graph([root(), { id: 2, parent: 1 }, { id: 3, parent: 1 }], [[2, 3]]);
        const edge = (blockerTaskId: number, blockedTaskId: number, blockerStatus = "Open") => ({
            dependencyId: 90 + blockerTaskId,
            blockerTaskId,
            blockedTaskId,
            otherStatus: { status: "Open" } as never,
            blockerStatus,
        });
        // 900 blocks the milestone, 901 did, and the milestone blocks 902.
        g.dependencyEdges.push(edge(900, 1), edge(901, 1, "Closed"), edge(1, 902));
        const s = computeSchedule(g, TODAY);
        expect(s.rootBlockerIds).toEqual([900]);
        expect(at(s, 2)).toMatchObject({ group: "now", outsideBlockers: 0, outsideHeldUpIds: [] });
        expect(at(s, 3)).toMatchObject({ group: "waiting", waitingOn: [2], outsideBlockers: 0 });
    });

    it("an outside blocker of a lone task is that task's own", () => {
        const g = graph([{ id: 1 }]);
        g.dependencyEdges.push({
            dependencyId: 9,
            blockerTaskId: 900,
            blockedTaskId: 1,
            otherStatus: { status: "Open" } as never,
            blockerStatus: "Open",
        });
        const s = computeSchedule(g, TODAY);
        expect(s.rootBlockerIds).toEqual([]);
        expect(at(s, 1)).toMatchObject({ group: "waiting", outsideBlockers: 1 });
    });

    it("groups: Open or WIP with no open blocker start now; Pending, Blocked or blocked wait", () => {
        const s = computeSchedule(
            graph(
                [
                    root(),
                    { id: 2, parent: 1, status: "Open" },
                    { id: 3, parent: 1, status: "WIP" },
                    { id: 4, parent: 1, status: "Pending" },
                    { id: 5, parent: 1, status: "Blocked" },
                    { id: 6, parent: 1, status: "Open" },
                    { id: 7, parent: 1, status: "Closed" },
                    { id: 8, parent: 1, status: "Open" },
                ],
                [
                    [2, 6],
                    [7, 8],
                ]
            ),
            TODAY
        );
        expect(Object.fromEntries(s.tasks.map((t) => [t.taskId, t.group]))).toEqual({
            2: "now",
            3: "now",
            4: "waiting",
            5: "waiting",
            6: "waiting",
            8: "now",
        });
    });

    it("closed, rejected, deleted and tasks under a closed parent are not scheduled", () => {
        const s = computeSchedule(
            graph([
                root(),
                { id: 2, parent: 1, status: "Rejected" },
                { id: 3, parent: 1, status: "Deleted" },
                { id: 4, parent: 1, status: "Closed" },
                { id: 5, parent: 4, status: "Open" },
                { id: 6, parent: 1, status: "Open" },
            ]),
            TODAY
        );
        expect(s.tasks.map((t) => t.taskId)).toEqual([6]);
    });

    it("a cycle in bad data does not hang and still dates every task", () => {
        const s = computeSchedule(
            graph(
                [
                    root(),
                    { id: 2, parent: 1, effort: "Low" },
                    { id: 3, parent: 1, effort: "Low" },
                    { id: 4, parent: 1, effort: "Low" },
                ],
                [
                    [2, 3],
                    [3, 4],
                    [4, 2],
                    [2, 2],
                ]
            ),
            TODAY
        );
        expect(s.tasks).toHaveLength(3);
        for (const t of s.tasks) {
            expect(t.end).not.toBeNull();
            expect(t.spareDays).not.toBeNull();
        }
    });

    it("effort days and undated estimates are options", () => {
        const g = graph(
            [
                root(null),
                { id: 2, parent: 1, effort: "Moderate" },
                { id: 3, parent: 1, effort: "Low", due: "2026-12-10" },
            ],
            [[2, 3]]
        );
        const base = computeSchedule(g, TODAY);
        expect(at(base, 2).end).toBe("2026-12-08");
        const longer = computeSchedule(g, TODAY, { effortDays: { Moderate: 4 } });
        expect(at(longer, 2).end).toBe("2026-12-10");
        const off = computeSchedule(g, TODAY, { estimateUndated: false });
        expect(at(off, 2)).toMatchObject({
            start: null,
            end: null,
            spareDays: null,
            estimated: true,
        });
        // An unscheduled blocker adds no days to the task it blocks.
        expect(at(off, 3)).toMatchObject({ start: "2026-12-07", end: "2026-12-10" });
    });

    it("no effort set counts as one day", () => {
        const s = computeSchedule(graph([root(), { id: 2, parent: 1, effort: null }]), TODAY);
        expect(at(s, 2).effortDays).toBe(1);
    });

    it("an empty graph and a milestone graph with no root give an empty schedule", () => {
        const s = computeSchedule(
            { rootTaskId: -1, tasks: [], externalTasks: [], dependencyEdges: [] },
            TODAY
        );
        expect(s.tasks).toEqual([]);
        expect(s.target).toBeNull();
        expect(s.targetSource).toBe("none");
        expect(s.expectedFinish).toBeNull();
    });
});

describe("computeSchedule: time zones", () => {
    const original = process.env.TZ;
    afterEach(() => {
        if (original === undefined) delete process.env.TZ;
        else process.env.TZ = original;
    });

    it.each(["America/Los_Angeles", "Pacific/Honolulu", "Asia/Tokyo", "Pacific/Kiritimati"])(
        "gives the same dates in %s",
        (zone) => {
            process.env.TZ = zone;
            const s = computeSchedule(example(false), TODAY);
            expect(dayOf(at(s, 46).end as string)).toBe("12-14");
            expect(dayOf(at(s, 50).latestEnd as string)).toBe("12-17");
            expect(at(s, 50).spareDays).toBe(0);
            expect(s.target).toBe("2026-12-18");
        }
    );
});

describe("computeSchedule: size", () => {
    it("500 tasks and 800 links compute fast", () => {
        const tasks: T[] = [root(null)];
        const blocks: Array<[number, number]> = [];
        const efforts = ["Minimal", "Low", "Moderate", "High", "Extensive"];
        for (let i = 2; i <= 501; i++) {
            tasks.push({
                id: i,
                parent: 1,
                effort: efforts[i % 5],
                who: `u${i % 12}`,
                due: i % 3 === 0 ? `2026-12-${String(8 + (i % 20)).padStart(2, "0")}` : null,
            });
        }
        // 800 links, always from a lower to a higher id (a DAG), spread to make long chains.
        let seed = 7;
        const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
        const seen = new Set<string>();
        while (blocks.length < 800) {
            const a = 2 + Math.floor(rnd() * 499);
            const b = a + 1 + Math.floor(rnd() * 8);
            if (b > 501 || seen.has(`${a}-${b}`)) continue;
            seen.add(`${a}-${b}`);
            blocks.push([a, b]);
        }
        const g = graph(tasks, blocks);
        computeSchedule(g, TODAY); // warm up
        const runs = 20;
        const t0 = performance.now();
        for (let i = 0; i < runs; i++) computeSchedule(g, TODAY);
        const each = (performance.now() - t0) / runs;
        console.log(`computeSchedule 500 tasks / 800 links: ${each.toFixed(2)} ms per run`);
        // The goal is under 20 ms (about 11 ms measured on the dev machine); CI shares its CPU, so the
        // test fails only at 3 times that.
        expect(each).toBeLessThan(60);
    });
});
