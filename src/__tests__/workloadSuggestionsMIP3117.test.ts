/**
 * What would free an over-full Workload tile (MIP-3117): one day later or someone with room,
 * never at the price of another over-full tile.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
    applyTaskEdit,
    taskPatchOf,
} from "../features/tasks/diagram/components/taskFlowCanvasHelpers";
import type { TaskGraph } from "../features/tasks/diagram/types";
import * as maths from "../features/tasks/diagram/utils/computeSchedule";
import { buildWorkloadGrid } from "../features/tasks/diagram/views/workloadGrid";
import {
    MAX_SUGGESTIONS,
    MAX_TASKS_TRIED,
    suggestWorkloadFixes,
} from "../features/tasks/diagram/views/workloadSuggestions";

vi.mock("../features/tasks/diagram/utils/computeSchedule", async (original) => {
    const real =
        await original<typeof import("../features/tasks/diagram/utils/computeSchedule")>();
    return { ...real, computeSchedule: vi.fn(real.computeSchedule) };
});

/** A Monday. */
const TODAY = "2026-12-07";
const NAMES: Record<string, string> = { u1: "Zed", u2: "Ben", u3: "Ada" };

type Row = {
    id: number;
    who?: string | null;
    effort?: string;
    due?: string | null;
    start?: string;
    status?: string;
};

const graphOf = (rows: Row[], rootDue = "2026-12-18"): TaskGraph => ({
    rootTaskId: 1,
    externalTasks: [],
    dependencyEdges: [],
    tasks: [
        {
            id: "1",
            status: "Open",
            isMilestone: true,
            dueDate: rootDue,
            parentTaskId: null,
        },
        ...rows.map((r) => {
            const who = r.who === undefined ? "u1" : r.who;
            return {
                id: String(r.id),
                displayId: `ONB-${r.id}`,
                title: `Task ${r.id}`,
                status: r.status ?? "Open",
                effortLevel: r.effort ?? "Low",
                dueDate: r.due ?? null,
                startDate: r.start ?? null,
                assigneeId: who,
                assigneeName: who == null ? null : NAMES[who],
                assigneeEmail: who == null ? null : `${who}@example.com`,
                assigneeImgPath: null,
                parentTaskId: "1",
                isMilestone: false,
            };
        }),
    ] as unknown as TaskGraph["tasks"],
});

const suggest = (graph: TaskGraph, personId = "u1", columnKey = TODAY, skip?: number[]) => {
    const schedule = maths.computeSchedule(graph, TODAY);
    const grid = buildWorkloadGrid(graph, schedule, TODAY, "u1");
    vi.mocked(maths.computeSchedule).mockClear();
    return suggestWorkloadFixes({
        graph,
        schedule,
        grid,
        personId,
        columnKey,
        skipTaskIds: new Set(skip),
    });
};

const two = (extra: Row[] = []): Row[] => [{ id: 2, due: TODAY }, { id: 3, due: TODAY }, ...extra];

describe("workload suggestions", () => {
    beforeEach(() => vi.mocked(maths.computeSchedule).mockClear());

    it("offers one day later for a task with time to spare, and someone with room", () => {
        const found = suggest(graphOf(two([{ id: 4, who: "u2" }])));
        expect(found).toHaveLength(MAX_SUGGESTIONS);
        expect(found[0]).toEqual({
            kind: "later",
            taskId: 2,
            dueDate: "2026-12-08",
            fromDueDate: TODAY,
        });
    });

    it("gives the task to the person with the most room on those days", () => {
        const graph = graphOf(
            two([
                { id: 4, who: "u2", due: TODAY },
                // Ada has nothing left open.
                { id: 5, who: "u3", status: "Closed" },
            ]),
            // The milestone ends today: nothing has a day to spare.
            TODAY
        );
        const found = suggest(graph);
        expect(found.map((s) => s.kind)).toEqual(["reassign", "reassign"]);
        for (const s of found)
            expect(s.kind === "reassign" && s.to).toMatchObject({ userId: "u3", name: "Ada" });
    });

    it("offers no one when nobody has room", () => {
        const graph = graphOf(two([{ id: 4, who: "u2", due: TODAY }]), TODAY);
        expect(suggest(graph)).toEqual([]);
    });

    it("never moves work onto a day that would become over-full", () => {
        // Tuesday is already full: a day later would spread work onto it.
        const graph = graphOf(two([{ id: 4, start: "2026-12-08", due: "2026-12-08" }]));
        expect(suggest(graph)).toEqual([]);
    });

    it("does not offer a later day without spare days, or for a worked-out or late date", () => {
        expect(suggest(graphOf(two(), TODAY))).toEqual([]);
        expect(suggest(graphOf([{ id: 2 }, { id: 3 }], TODAY))).toEqual([]);
        expect(
            suggest(
                graphOf([
                    { id: 2, due: "2026-12-01" },
                    { id: 3, due: "2026-12-01" },
                ]),
                "u1",
                "2026-12-08"
            )
        ).toEqual([]);
    });

    it("says nothing for a tile that is not over-full, or for tasks of nobody", () => {
        expect(suggest(graphOf([{ id: 2, due: TODAY }]))).toEqual([]);
        const nobody = graphOf(two().map((r) => ({ ...r, who: null })));
        expect(suggest(nobody, maths.NO_ASSIGNEE)).toEqual([]);
    });

    it("leaves out a task with a change already waiting", () => {
        const found = suggest(graphOf(two()), "u1", TODAY, [2]);
        expect(found.map((s) => s.taskId)).toEqual([3]);
    });

    it("tries a bounded number of tasks of a very full tile", () => {
        const rows = Array.from({ length: 40 }, (_, i) => ({ id: i + 2, due: TODAY }));
        suggest(graphOf(rows));
        expect(vi.mocked(maths.computeSchedule).mock.calls.length).toBeLessThanOrEqual(
            MAX_TASKS_TRIED
        );
    });

    it("works on a weekly tile", () => {
        // Six days of work due this week, five working days in it.
        const rows = [
            ...Array.from({ length: 6 }, (_, i) => ({ id: i + 2, due: "2026-12-11" })),
            { id: 20, who: "u2" },
        ];
        const graph = graphOf(rows, "2027-06-01");
        const found = suggest(graph);
        expect(found.length).toBeGreaterThan(0);
        expect(found[0].kind).toBe("reassign");
    });
});

describe("the assignee in a card edit", () => {
    const assignee = { userId: "u2", name: "Ben", email: "b@example.com", imgPath: "/b.png" };

    it("is sent as the id, and drawn with all of the person", () => {
        expect(taskPatchOf({ assignee })).toEqual({ assignee: "u2" });
        expect(applyTaskEdit({ assigneeId: "u1" } as never, { assignee })).toMatchObject({
            assigneeId: "u2",
            assigneeName: "Ben",
            assigneeEmail: "b@example.com",
            assigneeImgPath: "/b.png",
        });
    });
});
