/**
 * The verdict of a milestone and the project's status line (MIP-3136). Pure.
 */
import { describe, expect, it } from "vitest";

import type { TaskGraph } from "../features/tasks/diagram/types";
import {
    milestoneStanding,
    projectStandings,
} from "../features/tasks/diagram/utils/milestoneVerdict";
import type { TaskTableProps } from "../types/tasks";

const TODAY = "2026-12-14"; // a Monday

type Over = Omit<Partial<TaskTableProps>, "id" | "parentTaskId"> & {
    id: number;
    parentTaskId?: number | null;
};
const row = (o: Over): TaskTableProps =>
    ({
        displayId: `T-${o.id}`,
        title: `t${o.id}`,
        status: "Open",
        effortLevel: "Minimal",
        priority: null,
        dueDate: null,
        startDate: null,
        isMilestone: false,
        ...o,
        id: String(o.id),
        parentTaskId: o.parentTaskId == null ? null : String(o.parentTaskId),
    }) as unknown as TaskTableProps;

const ms = (id: number, dueDate: string | null = null, status = "Open") =>
    row({ id, isMilestone: true, dueDate, status, effortLevel: null });

type Edge = TaskGraph["dependencyEdges"][number];
const blocks = (blockerTaskId: number, blockedTaskId: number): Edge => ({
    dependencyId: blockerTaskId * 1000 + blockedTaskId,
    blockerTaskId,
    blockedTaskId,
    otherStatus: { status: "Open" } as never,
    blockerStatus: "Open",
});

const standing = (
    milestone: TaskTableProps,
    tasks: TaskTableProps[],
    edges: Edge[] = [],
    sprintEnd: string | null = null
) => milestoneStanding(milestone, tasks, edges, TODAY, sprintEnd);

describe("the verdict, first match wins", () => {
    const m = ms(1, "2026-12-18");

    it("No open tasks: closed and rejected work does not count, even without a date", () => {
        const s = standing(ms(1), [
            row({ id: 2, parentTaskId: 1, status: "Closed" }),
            row({ id: 3, parentTaskId: 1, status: "Rejected" }),
        ]);
        expect(s.verdict).toBe("empty");
        expect(s.finish).toBeNull();
    });

    it("No due date: open work and nothing to compare with", () => {
        const s = standing(ms(1), [row({ id: 2, parentTaskId: 1 })]);
        expect(s.verdict).toBe("noDate");
        expect(s.finish).toBeNull();
        expect(s.due).toBeNull();
    });

    it("uses the sprint end when the milestone has no due date", () => {
        const s = standing(ms(1), [row({ id: 2, parentTaskId: 1 })], [], "2026-12-18");
        expect(s).toMatchObject({ verdict: "ok", due: "2026-12-18", dueFrom: "sprint" });
    });

    it("Only waiting: another milestone blocks it as a whole, and its own tasks are counted as they are", () => {
        const s = standing(m, [row({ id: 2, parentTaskId: 1 })], [blocks(900, 1)]);
        expect(s).toMatchObject({ verdict: "wait", open: 1, waiting: 0 });
    });

    it("Late: the due date has passed", () => {
        const s = standing(ms(1, "2026-12-11"), [row({ id: 2, parentTaskId: 1 })]);
        expect(s.verdict).toBe("late");
        expect(s.finish).toBe("2026-12-14");
    });

    it("Will miss its date: the earliest finish is after it", () => {
        const s = standing(
            ms(1, "2026-12-15"),
            [
                row({ id: 2, parentTaskId: 1, effortLevel: "Extensive" }),
                row({ id: 3, parentTaskId: 1, status: "Pending" }),
            ],
            []
        );
        expect(s.verdict).toBe("miss");
        expect(s.finish).toBe("2026-12-18");
    });

    it("Only waiting: every open task is Pending, Blocked or behind an open blocker", () => {
        const s = standing(
            m,
            [
                row({ id: 2, parentTaskId: 1, status: "Pending" }),
                row({ id: 3, parentTaskId: 1, status: "Blocked" }),
                row({ id: 4, parentTaskId: 1 }),
            ],
            [blocks(99, 4)]
        );
        expect(s).toMatchObject({ verdict: "wait", open: 3, waiting: 3 });
    });

    it("On track: in time, and at least one task can be worked on", () => {
        const s = standing(m, [
            row({ id: 2, parentTaskId: 1, status: "Pending" }),
            row({ id: 3, parentTaskId: 1 }),
        ]);
        expect(s).toMatchObject({ verdict: "ok", open: 2, waiting: 1 });
        expect(s.finish).toBe("2026-12-14");
    });

    it("counts work items: a task with open sub-tasks is its sub-tasks", () => {
        const s = standing(m, [
            row({ id: 2, parentTaskId: 1 }),
            row({ id: 3, parentTaskId: 2 }),
            row({ id: 4, parentTaskId: 2 }),
        ]);
        expect(s.open).toBe(2);
    });
});

describe("a task due after the milestone", () => {
    const m = ms(1, "2026-12-18");

    it("is left out of the earliest finish and counted, so one far-off task decides nothing", () => {
        const s = standing(
            m,
            [
                row({ id: 2, parentTaskId: 1 }),
                row({ id: 3, parentTaskId: 1, dueDate: "2027-11-30" }),
                // It waits on the far one: it must not inherit that date.
                row({ id: 4, parentTaskId: 1 }),
            ],
            [blocks(3, 4)]
        );
        expect(s).toMatchObject({ verdict: "ok", dueAfter: 1, finish: "2026-12-14" });
    });

    it("when every open task is due after it, the milestone will miss its date, with no finish", () => {
        const s = standing(m, [row({ id: 2, parentTaskId: 1, dueDate: "2027-11-30" })]);
        expect(s).toMatchObject({ verdict: "miss", dueAfter: 1, finish: null });
    });

    it("counts overdue tasks", () => {
        const s = standing(m, [row({ id: 2, parentTaskId: 1, dueDate: "2026-12-10" })]);
        expect(s.overdue).toBe(1);
    });
});

describe("the project", () => {
    const graph = (
        milestones: TaskTableProps[],
        tasks: Record<number, TaskTableProps[]>,
        edges: Edge[] = [],
        progress: Array<[number, number, number]> = []
    ): TaskGraph => ({
        kind: "milestones",
        rootTaskId: -1,
        tasks: milestones,
        externalTasks: [],
        dependencyEdges: [],
        milestoneProgress: new Map(progress.map(([id, total, closed]) => [id, { total, closed }])),
        milestoneWork: {
            tasksByMilestone: new Map(Object.entries(tasks).map(([k, v]) => [Number(k), v])),
            dependencyEdges: edges,
        },
    });

    it("leaves closed milestones out, groups by verdict, and counts them for the status line", () => {
        const g = graph(
            [
                ms(10, "2026-12-30"),
                ms(20, "2026-12-11"),
                ms(30, "2026-12-15"),
                ms(40, "2026-12-01", "Closed"),
                ms(50),
                ms(60, "2026-12-20"),
            ],
            {
                10: [row({ id: 11, parentTaskId: 10 })],
                20: [row({ id: 21, parentTaskId: 20 })],
                30: [row({ id: 31, parentTaskId: 30, effortLevel: "Extensive" })],
                40: [row({ id: 41, parentTaskId: 40 })],
                60: [row({ id: 61, parentTaskId: 60, status: "Pending" })],
            },
            [],
            [
                [10, 4, 2],
                [20, 2, 1],
            ]
        );
        const p = projectStandings(g, TODAY, new Map());
        expect(p.rows.map((r) => [r.taskId, r.verdict])).toEqual([
            [20, "late"],
            [30, "miss"],
            [60, "wait"],
            [10, "ok"],
            [50, "empty"],
        ]);
        expect(p.counts).toEqual({ late: 1, miss: 1, wait: 1, ok: 1, noDate: 0, empty: 1 });
        expect([p.closed, p.total]).toEqual([3, 6]);
        // The next date, today or later, of a milestone with open tasks.
        expect(p.nextDue).toEqual({ date: "2026-12-15", count: 1 });
    });

    it("links milestones by the blocking links of their tasks", () => {
        const g = graph(
            [ms(10, "2026-12-30"), ms(20, "2026-12-30")],
            {
                10: [row({ id: 11, parentTaskId: 10 })],
                20: [row({ id: 21, parentTaskId: 20 })],
            },
            [blocks(11, 21)]
        );
        const p = projectStandings(g, TODAY, new Map());
        const of = (id: number) => p.rows.find((r) => r.taskId === id)!;
        expect(of(20).waitsOn).toEqual(["T-10"]);
        expect(of(10).holdsUp).toEqual(["T-20"]);
        expect(of(20).verdict).toBe("wait");
    });

    it("sorts a group by due date, then by Weight", () => {
        const g = graph(
            [
                ms(10),
                ms(20, "2027-01-30"),
                row({ id: 30, isMilestone: true, dueDate: "2027-01-30", priority: "Critical" }),
                ms(40, "2027-01-10"),
            ],
            {
                10: [row({ id: 11, parentTaskId: 10 })],
                20: [row({ id: 21, parentTaskId: 20 })],
                30: [row({ id: 31, parentTaskId: 30 })],
                40: [row({ id: 41, parentTaskId: 40 })],
            }
        );
        const p = projectStandings(g, TODAY, new Map());
        expect(p.rows.filter((r) => r.verdict === "ok").map((r) => r.taskId)).toEqual([
            40, 30, 20,
        ]);
    });
});
