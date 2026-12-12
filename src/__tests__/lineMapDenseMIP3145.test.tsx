/**
 * The dense Line map (MIP-3145): red is only for the chain that sets the end date, arrows fade
 * when there are many, an outside blocker shows where it sits, and the sentence on top counts a
 * sub-task due after its parent.
 */
import { describe, expect, it } from "vitest";

import { withMilestoneNames } from "../features/tasks/diagram/services/loadTaskGraph";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule } from "../features/tasks/diagram/utils/computeSchedule";
import { drivingChain, dueAfterParentCount } from "../features/tasks/diagram/utils/lineMapFacts";
import type { TaskTableProps } from "../types/tasks";

const TODAY = "2026-12-07";

const row = (id: number, extra: Partial<TaskTableProps> = {}) =>
    ({
        id: String(id),
        displayId: `T-${id}`,
        title: `Task ${id}`,
        status: "Open",
        effortLevel: "Low",
        dueDate: null,
        parentTaskId: null,
        ...extra,
    }) as TaskTableProps;

const graphOf = (tasks: TaskTableProps[], links: Array<[number, number]> = []): TaskGraph => ({
    rootTaskId: 1,
    tasks: [row(1, { isMilestone: true, dueDate: "2026-12-18", milestoneId: 5 }), ...tasks],
    externalTasks: [],
    dependencyEdges: links.map(([blockerTaskId, blockedTaskId], i) => ({
        dependencyId: i,
        blockerTaskId,
        blockedTaskId,
        otherStatus: { status: "Open" } as never,
    })),
});

describe("the chain that sets the end date", () => {
    it("follows the tightest blocker back, not every blocker", () => {
        const schedule = computeSchedule(
            graphOf(
                [row(10, { effortLevel: "Extensive" }), row(11), row(12), row(13)],
                [
                    [10, 12],
                    [11, 12],
                    [12, 13],
                ]
            ),
            TODAY
        );
        expect(drivingChain(schedule, 13)).toEqual([10, 12, 13]);
    });
});

describe("due after the parent", () => {
    it("counts a sub-task due later than its parent, not one later than the root", () => {
        const graph = graphOf([
            row(10, { dueDate: "2026-12-10" }),
            row(11, { dueDate: "2026-12-11", parentTaskId: "10" }),
            row(12, { dueDate: "2026-12-09", parentTaskId: "10" }),
            row(13, { dueDate: "2026-12-31", parentTaskId: "1" }),
        ]);
        expect(dueAfterParentCount(computeSchedule(graph, TODAY), graph)).toBe(1);
    });
});

describe("an outside task's milestone", () => {
    it("is named when it is another one than the graph's", () => {
        const rows = [
            row(1, { isMilestone: true, milestoneId: 5, title: "Ours" }),
            row(2, { isMilestone: true, milestoneId: 6, title: "Billing" }),
            row(20, { milestoneId: 6 }),
            row(21, { milestoneId: 5 }),
        ];
        const byId = new Map(rows.map((r) => [Number(r.id), r]));
        const named = withMilestoneNames([row(20), row(21), row(99)], byId, rows[0]);
        expect(named.map((t) => (t as { milestoneName?: string }).milestoneName)).toEqual([
            "Billing",
            undefined,
            undefined,
        ]);
    });
});
