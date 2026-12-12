import { describe, expect, it } from "vitest";

import { computeOverview } from "../features/tasks/diagram/components/taskFlowCanvasHelpers";
import type { TaskGraph } from "../features/tasks/diagram/types";

// The header's dates are the milestone's own, not the latest date of a task under it: the
// schedule views right below judge the work against the milestone's due date.

const row = (
    id: number,
    parentTaskId: number | null,
    startDate: string | null,
    dueDate: string | null
) => ({
    id,
    parentTaskId,
    status: "Open",
    startDate,
    dueDate,
});
const span = (rootStart: string | null, rootDue: string | null) => {
    const o = computeOverview(
        {
            rootTaskId: 1,
            tasks: [
                row(1, null, rootStart, rootDue),
                row(2, 1, "2026-12-01", "2026-12-09"),
                row(3, 1, null, "2026-12-07"),
            ],
            externalTasks: [],
            dependencyEdges: [],
        } as unknown as TaskGraph,
        new Map(),
        new Map()
    );
    return [o.spanStart, o.spanEnd, o.spanDays];
};

describe("the dates in the task graph's header", () => {
    it("end on the root's due date, not on a later task's", () => {
        expect(span("2026-12-02", "2026-12-05")).toEqual(["2026-12-02", "2026-12-05", 4]);
    });
    it("start with the earliest task when the root has no start", () => {
        expect(span(null, "2026-12-05")).toEqual(["2026-12-01", "2026-12-05", 5]);
    });
    it("show no start that is after the due date", () => {
        expect(span(null, "2026-11-20")).toEqual([null, "2026-11-20", null]);
    });
    it("span the tasks when the root has no due date", () => {
        expect(span("2026-12-02", null)).toEqual(["2026-12-01", "2026-12-09", 9]);
    });
});
