/**
 * MIP-3154: Runway and the milestone cards read a task the way the rest of the app does. What
 * sits under a deleted task or milestone is not open work, and a task counts in one milestone
 * only. Each case asks the Workload view too: the two must give the same totals.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { loadMilestoneGraph } from "../features/tasks/diagram/services/loadMilestoneGraph";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { projectStandings } from "../features/tasks/diagram/utils/milestoneVerdict";
import { buildProjectWorkload } from "../features/tasks/diagram/views/projectWorkloadModel";
import type { UserProps } from "../types/admin";
import type { TaskDependencyRef, TaskTableProps } from "../types/tasks";

const loaders = vi.hoisted(() => ({ tasks: vi.fn(), deps: vi.fn(), list: vi.fn() }));
vi.mock("../features/tasks/diagram/services/loadTaskGraph", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../features/tasks/diagram/services/loadTaskGraph")>()),
    loadAllProjectTasks: (...args: unknown[]) => loaders.tasks(...args),
}));
vi.mock("../features/tasks/services/loadTaskDependencies", () => ({
    loadTaskDependenciesBatched: (...args: unknown[]) => loaders.deps(...args),
}));
vi.mock("../features/tasks/sprint-milestone/services/loadProjectMilestones", () => ({
    loadProjectMilestones: (...args: unknown[]) => loaders.list(...args),
}));

const TODAY = "2026-12-12";

type Over = { status?: string; parent?: number; milestoneId?: number };

const task = (id: number, over: Over = {}) =>
    ({
        id: String(id),
        title: `t${id}`,
        status: over.status ?? "Open",
        effortLevel: "Low",
        assigneeId: "u1",
        assigneeName: "Aiko",
        isMilestone: false,
        parentTaskId: over.parent == null ? null : String(over.parent),
        milestoneId: over.milestoneId ?? null,
        projectId: 1,
    }) as unknown as TaskTableProps;

/** A milestone's backing row; its milestone id is the row id times 100. */
const milestone = (id: number, over: Over = {}) =>
    ({
        ...task(id, { ...over, milestoneId: id * 100 }),
        isMilestone: true,
        dueDate: "2026-12-31",
    }) as TaskTableProps;

const load = async (rows: TaskTableProps[]) => {
    loaders.tasks.mockResolvedValue(rows);
    return (await loadMilestoneGraph({ userId: "me" } as UserProps, 1, "tok")) as TaskGraph;
};

/** Open work per milestone, as Runway counts it and as Workload does. */
const totals = (graph: TaskGraph) => {
    const runway = new Map(
        projectStandings(graph, TODAY, new Map()).rows.map((r) => [r.taskId, r])
    );
    const workload = buildProjectWorkload(
        graph,
        { unassigned: "No one", noMilestone: "No milestone" },
        new Map(),
        new Date(`${TODAY}T12:00:00`)
    );
    return {
        runway: Object.fromEntries([...runway].map(([id, r]) => [id, r.open])),
        rows: runway,
        workload: workload.taskCount,
    };
};

beforeEach(() => {
    loaders.deps.mockReset().mockResolvedValue({ byTask: {}, failedIds: [] });
    loaders.list.mockReset().mockResolvedValue({ milestones: [] });
});

describe("open work under something deleted (MIP-3154)", () => {
    it("a sub-task of a deleted task is not open work", async () => {
        const graph = await load([
            milestone(10),
            task(20, { parent: 10, status: "Deleted" }),
            task(21, { parent: 20 }),
        ]);
        const t = totals(graph);
        expect(t.runway).toEqual({ 10: 0 });
        expect(t.rows.get(10)?.verdict).toBe("empty");
        expect(t.workload).toBe(0);
    });

    it("the tasks of a deleted milestone count nowhere, also when it sat inside another", async () => {
        const graph = await load([
            milestone(10),
            milestone(11, { parent: 10, status: "Deleted" }),
            task(20, { parent: 11 }),
            task(21, { milestoneId: 1100 }),
        ]);
        const t = totals(graph);
        expect(t.runway).toEqual({ 10: 0 });
        expect(t.workload).toBe(0);
    });

    it("a milestone under a deleted task has no open work", async () => {
        const graph = await load([
            task(5, { status: "Deleted" }),
            milestone(10, { parent: 5 }),
            task(20, { parent: 10 }),
        ]);
        const t = totals(graph);
        expect(t.runway).toEqual({ 10: 0 });
        expect(t.workload).toBe(0);
    });

    it("a milestone under a closed task has no open work either", async () => {
        const graph = await load([
            task(5, { status: "Closed" }),
            milestone(10, { parent: 5 }),
            task(20, { parent: 10 }),
        ]);
        const t = totals(graph);
        expect(t.runway).toEqual({ 10: 0 });
        expect(t.workload).toBe(0);
    });

    it("a task that names the milestone but hangs under a deleted task elsewhere", async () => {
        const graph = await load([
            milestone(10),
            task(5, { status: "Deleted" }),
            task(20, { parent: 5, milestoneId: 1000 }),
        ]);
        const t = totals(graph);
        expect(t.runway).toEqual({ 10: 0 });
        expect(t.workload).toBe(0);
    });

    it("a blocker under a deleted task holds nothing up", async () => {
        // The lookup of the blocked task reports the blocker's OWN status.
        loaders.deps.mockResolvedValue({
            byTask: {
                30: {
                    blocking: [],
                    blockedBy: [
                        {
                            dependencyId: 1,
                            otherTaskId: 21,
                            status: { status: "Open" },
                        } as TaskDependencyRef,
                    ],
                },
            },
            failedIds: [],
        });
        const graph = await load([
            milestone(10),
            task(20, { parent: 10, status: "Deleted" }),
            task(21, { parent: 20 }),
            milestone(11),
            task(30, { parent: 11 }),
        ]);
        const row = totals(graph).rows.get(11);
        expect(row?.waiting).toBe(0);
        expect(row?.verdict).toBe("ok");
        expect(row?.waitsOn).toEqual([]);
    });
});

describe("one milestone per task (MIP-3154)", () => {
    it("a milestone inside another keeps its tasks to itself", async () => {
        const graph = await load([
            milestone(10),
            task(20, { parent: 10 }),
            milestone(11, { parent: 10 }),
            task(21, { parent: 11 }),
        ]);
        const t = totals(graph);
        expect(t.runway).toEqual({ 10: 1, 11: 1 });
        expect(t.workload).toBe(2);
    });

    it("a task that names its milestone without hanging under its row is counted there", async () => {
        const graph = await load([milestone(10), task(20, { milestoneId: 1000 })]);
        const t = totals(graph);
        expect(t.runway).toEqual({ 10: 1 });
        expect(t.workload).toBe(1);
    });
});
