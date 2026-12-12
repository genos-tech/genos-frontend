/**
 * The schedule views' tab order and the one hide or show closed choice (MIP-3150). How faded work
 * looks, and the toggle's place at phone width, are checked by screenshot.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, render, renderHook, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule } from "../features/tasks/diagram/utils/computeSchedule";
import { finishedTasks } from "../features/tasks/diagram/utils/finishedTasks";
import { layoutLineMap } from "../features/tasks/diagram/utils/layoutLineMap";
import { closedMilestones } from "../features/tasks/diagram/utils/milestoneVerdict";
import { withFinished } from "../features/tasks/diagram/views/lineMap/withFinished";
import ProjectLineMapView from "../features/tasks/diagram/views/ProjectLineMapView";
import ProjectRunwayView from "../features/tasks/diagram/views/ProjectRunwayView";
import {
    PROJECT_SCHEDULE_VIEWS,
    SCHEDULE_VIEWS,
} from "../features/tasks/diagram/views/scheduleViews";
import { TASK_GRAPH_VIEW_IDS } from "../features/tasks/diagram/views/taskGraphViews";
import {
    buildWorkload,
    doneByPerson,
    UNASSIGNED,
    withDonePeople,
} from "../features/tasks/diagram/views/workloadModel";
import WorkloadView from "../features/tasks/diagram/views/WorkloadView";
import { HIDE_CLOSED_KEY, useHideClosedPreference } from "../hooks/common/useHideClosedPreference";
import { buildJoyTheme } from "../theme/purplePalette";
import type { TaskTableProps } from "../types/tasks";

vi.mock("../features/tasks/components/card", () => ({ AssigneeAvatar: () => null }));
vi.mock("../hooks/tasks/useProjectStatuses", () => ({
    useProjectStatuses: () => ({ statuses: [], loaded: true, failed: false }),
}));

const TODAY = "2026-12-14";

const row = (id: number, extra: Record<string, unknown> = {}) =>
    ({
        id: String(id),
        displayId: `T-${id}`,
        title: `Item ${id}`,
        status: "Open",
        effortLevel: "Low",
        priority: "Normal",
        dueDate: null,
        startDate: null,
        assigneeId: "u1",
        assigneeName: "Aiko",
        parentTaskId: "1",
        isMilestone: false,
        ...extra,
    }) as unknown as TaskTableProps;

/** 2 (closed) blocked 3 (open); 4 is closed and alone, Ben's only task. */
const graph: TaskGraph = {
    rootTaskId: 1,
    externalTasks: [],
    tasks: [
        row(1, { isMilestone: true, parentTaskId: null, dueDate: "2026-12-30" }),
        row(2, { status: "Closed", dueDate: "2026-12-10" }),
        row(3, { dueDate: "2026-12-20" }),
        row(4, { status: "Closed", assigneeId: "u2", assigneeName: "Ben", dueDate: "2027-01-10" }),
        row(5, { status: "Deleted" }),
    ],
    dependencyEdges: [
        { dependencyId: 1, blockerTaskId: 2, blockedTaskId: 3, otherStatus: { status: "Closed" } },
    ] as unknown as TaskGraph["dependencyEdges"],
};

const schedule = computeSchedule(graph, TODAY);
const data = {
    graph,
    error: null,
    setError: vi.fn(),
    openPreview: vi.fn(),
} as unknown as TaskGraphData;
const wrap = (ui: React.ReactElement) =>
    render(<CssVarsProvider theme={buildJoyTheme("purple")}>{ui}</CssVarsProvider>);

beforeEach(() => window.localStorage.clear());

describe("the tab order", () => {
    it("is Graph, Line map, Workload, Runway", () => {
        expect(TASK_GRAPH_VIEW_IDS).toEqual(["graph", "lineMap", "workload", "runway"]);
        expect(SCHEDULE_VIEWS.map((v) => v.id)).toEqual(["lineMap", "workload", "runway"]);
        // The project's views keep the same order, with what they have.
        const order = PROJECT_SCHEDULE_VIEWS.map((v) => TASK_GRAPH_VIEW_IDS.indexOf(v.id));
        expect(order).toEqual([...order].sort((a, b) => a - b));
    });
});

describe("the remembered choice", () => {
    it("hides closed tasks until the person asks, and remembers the answer", () => {
        const first = renderHook(() => useHideClosedPreference());
        expect(first.result.current[0]).toBe(true);
        act(() => first.result.current[1](false));
        expect(window.localStorage.getItem(HIDE_CLOSED_KEY)).toBe("false");
        expect(renderHook(() => useHideClosedPreference()).result.current[0]).toBe(false);
    });
});

describe("closed tasks in the views", () => {
    it("are the finished tasks, without deleted ones", () => {
        expect(finishedTasks(graph).map((t) => Number(t.id))).toEqual([2, 4]);
    });

    it("sit on the Line map line they were part of, never past today", () => {
        const drawn = withFinished(schedule, graph, TODAY);
        const map = layoutLineMap(drawn.schedule);
        expect(map.lines.map((l) => l.taskIds)).toEqual([[2, 3], [4]]);
        expect(drawn.schedule.byId.get(4)?.end).toBe(TODAY);
        // What the map says in words still reads the open work alone.
        expect(schedule.tasks.map((t) => t.taskId)).toEqual([3]);
    });

    it("never start a line or take open work from it, with no target date to rank by", () => {
        const undated: TaskGraph = {
            rootTaskId: 1,
            externalTasks: [],
            tasks: [row(1, { parentTaskId: null }), row(2, { status: "Closed" }), row(3)],
            dependencyEdges: graph.dependencyEdges,
        };
        const bare = computeSchedule(undated, TODAY, { estimateUndated: false });
        const map = layoutLineMap(withFinished(bare, undated, TODAY).schedule);
        expect(map.lines[0].taskIds).toEqual([2, 3]);
    });

    it("read as closed when only their parent is", () => {
        const under: TaskGraph = {
            ...graph,
            tasks: [
                row(1, { parentTaskId: null }),
                row(2, { status: "Closed" }),
                row(3, { parentTaskId: "2", status: "WIP" }),
            ],
        };
        expect(finishedTasks(under).map((t) => t.status)).toEqual(["Closed", "Closed"]);
    });

    it("count for nothing in Workload", () => {
        const work = buildWorkload(graph.tasks, "No one");
        const people = withDonePeople(work.people, doneByPerson(finishedTasks(graph)), "No one");
        expect(people.map((p) => [p.name, p.points, p.count])).toEqual([
            ["Aiko", 2, 1],
            ["Ben", 0, 0],
        ]);
        expect(people.some((p) => p.id === UNASSIGNED)).toBe(false);
    });

    it.each(["person", "window"])("are listed in Workload (%s) while shown", (grouping) => {
        window.localStorage.setItem("genos-task-workload-view", grouping);
        const id = grouping === "person" ? "workload-done" : "board-done";
        const props = { data, schedule };
        const hidden = wrap(<WorkloadView {...props} hideClosed />);
        expect(screen.queryAllByTestId(id)).toHaveLength(0);
        expect(screen.queryByText("Ben")).toBeNull();
        hidden.unmount();
        wrap(<WorkloadView {...props} hideClosed={false} />);
        expect(screen.getAllByTestId(id).map((el) => el.textContent)).toEqual(
            expect.arrayContaining([
                expect.stringContaining("Item 2"),
                expect.stringContaining("Item 4"),
            ])
        );
    });

    it.each([
        ["Runway", ProjectRunwayView],
        ["Line map", ProjectLineMapView],
        ["Workload", WorkloadView],
    ])("lists closed milestones in the project's %s while shown", (_name, View) => {
        const milestones: TaskGraph = {
            kind: "milestones",
            rootTaskId: -1,
            externalTasks: [],
            dependencyEdges: [],
            tasks: [
                row(10, { isMilestone: true, parentTaskId: null }),
                row(20, { isMilestone: true, parentTaskId: null, status: "Closed" }),
            ],
        };
        expect(closedMilestones(milestones).map((m) => m.taskId)).toEqual([20]);
        const props = { data: { ...data, graph: milestones }, schedule };
        const hidden = wrap(<View {...props} hideClosed />);
        expect(screen.queryByTestId("project-done")).toBeNull();
        hidden.unmount();
        wrap(<View {...props} hideClosed={false} />);
        expect(within(screen.getByTestId("project-done")).getByText("Item 20")).toBeTruthy();
    });
});
