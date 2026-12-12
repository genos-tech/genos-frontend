/**
 * The Workload view (MIP-3115): what fills each tile, and the two changes made from it. Layout
 * (phone transpose, right to left, light and dark) is checked by screenshot: jsdom has none.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule, NO_ASSIGNEE } from "../features/tasks/diagram/utils/computeSchedule";
import { SCHEDULE_VIEWS } from "../features/tasks/diagram/views/scheduleViews";
import { buildWorkloadGrid, workloadTone } from "../features/tasks/diagram/views/workloadGrid";
import WorkloadView from "../features/tasks/diagram/views/WorkloadView";
import { buildJoyTheme } from "../theme/purplePalette";

vi.mock("../features/tasks/components/card", () => ({ AssigneeAvatar: () => null }));

/** A Monday. */
const TODAY = "2026-12-07";

type Row = {
    id: number;
    who?: string | null;
    effort?: string;
    due?: string | null;
    status?: string;
};

const graphOf = (rows: Row[], rootDue: string | null = "2026-12-18"): TaskGraph => ({
    rootTaskId: 1,
    externalTasks: [],
    dependencyEdges: [],
    tasks: [
        {
            id: "1",
            displayId: "ONB-1",
            title: "Milestone",
            status: "Open",
            isMilestone: true,
            dueDate: rootDue,
            parentTaskId: null,
        },
        ...rows.map((r) => ({
            id: String(r.id),
            displayId: `ONB-${r.id}`,
            title: `Task ${r.id}`,
            status: r.status ?? "Open",
            effortLevel: r.effort ?? "Low",
            dueDate: r.due ?? null,
            startDate: null,
            assigneeId: r.who === undefined ? "u1" : r.who,
            assigneeName:
                r.who === null ? null : r.who === "u2" ? "Ben" : r.who === "u3" ? "Ada" : "Zed",
            parentTaskId: "1",
            isMilestone: false,
        })),
    ] as unknown as TaskGraph["tasks"],
});

const gridOf = (graph: TaskGraph, me = "u1") =>
    buildWorkloadGrid(graph, computeSchedule(graph, TODAY), TODAY, me);

describe("workload grid", () => {
    it("adds the tiles of each task up to its days of work", () => {
        const graph = graphOf([
            { id: 2, effort: "Extensive", due: "2026-12-11" },
            { id: 3, effort: "High" },
            { id: 4, who: "u2", effort: "Moderate", due: "2026-12-09" },
            // Late: one more day, whatever the effort.
            { id: 5, who: "u2", effort: "Extensive", due: "2026-12-01" },
            { id: 6, who: null, effort: "Minimal" },
        ]);
        const sums = new Map<number, number>();
        const grid = gridOf(graph);
        for (const person of grid.people)
            for (const cell of person.cells.values()) {
                expect(cell.amount).toBeCloseTo(cell.parts.reduce((a, p) => a + p.amount, 0));
                for (const p of cell.parts)
                    sums.set(p.task.taskId, (sums.get(p.task.taskId) ?? 0) + p.amount);
            }
        const want = new Map([
            [2, 5],
            [3, 3],
            [4, 2],
            [5, 1],
            [6, 1],
        ]);
        expect(sums.size).toBe(want.size);
        for (const [id, days] of want) expect(sums.get(id)).toBeCloseTo(days);
        expect(grid.people.map((p) => p.totalDays.toFixed(2))).toEqual(["8.00", "3.00", "1.00"]);
    });

    it("keeps the work of a task whose due date falls on a weekend", () => {
        const saturday = "2026-12-12";
        const graph = graphOf([{ id: 2, effort: "High", due: "2026-12-13" }]);
        const grid = buildWorkloadGrid(graph, computeSchedule(graph, saturday), saturday, "u1");
        const total = [...grid.people[0].cells.values()].reduce((a, c) => a + c.amount, 0);
        expect(total).toBeCloseTo(3);
    });

    it("puts the signed-in person first, the others by name, nobody last", () => {
        const graph = graphOf([
            { id: 2, who: null },
            { id: 3, who: "u3" },
            { id: 4, who: "u1" },
            { id: 5, who: "u2" },
        ]);
        expect(gridOf(graph, "u1").people.map((p) => p.id)).toEqual([
            "u1",
            "u3",
            "u2",
            NO_ASSIGNEE,
        ]);
    });

    it("draws days up to the target and counts the working days left", () => {
        const grid = gridOf(graphOf([{ id: 2 }]));
        expect(grid.unit).toBe("day");
        expect(grid.columns).toHaveLength(10);
        expect(grid.columns[0]).toMatchObject({ key: TODAY, capacity: 1, containsToday: true });
        expect(grid.daysLeft).toBe(10);
    });

    it("draws one column per week when the milestone ends far away", () => {
        const grid = gridOf(graphOf([{ id: 2, effort: "Extensive" }], "2027-12-06"));
        expect(grid.unit).toBe("week");
        expect(grid.columns.length).toBeGreaterThan(50);
        expect(grid.columns.length).toBeLessThan(55);
        expect(grid.columns[0].capacity).toBe(5);
        const total = [...grid.people[0].cells.values()].reduce((a, c) => a + c.amount, 0);
        expect(total).toBeCloseTo(5);
    });

    it("tones a tile from the number as written", () => {
        expect(workloadTone(0, 1)).toBe("free");
        expect(workloadTone(1.04, 1)).toBe("ok");
        expect(workloadTone(1.1, 1)).toBe("warning");
        expect(workloadTone(1.4, 1)).toBe("warning");
        expect(workloadTone(1.5, 1)).toBe("danger");
        expect(workloadTone(5, 5)).toBe("ok");
        expect(workloadTone(7.1, 5)).toBe("danger");
    });
});

describe("WorkloadView", () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
    });
    afterEach(() => vi.useRealTimers());

    const mount = (graph: TaskGraph, changeTask = vi.fn(async () => true)) => {
        const data = {
            graph,
            error: null,
            setError: vi.fn(),
            changeTask,
            changeTaskLater: vi.fn(),
            openPreview: vi.fn(),
        } as unknown as TaskGraphData;
        render(
            <CssVarsProvider theme={buildJoyTheme("purple")}>
                <WorkloadView
                    data={data}
                    myUserId="u1"
                    schedule={computeSchedule(graph, TODAY)}
                    hideClosed
                />
            </CssVarsProvider>
        );
        return { changeTask, data };
    };

    it("is registered as a view", () => {
        expect(SCHEDULE_VIEWS.map((v) => v.id)).toContain("workload");
    });

    it("names each tile with person, day and amount, and moves between tiles by arrow", () => {
        mount(
            graphOf([
                { id: 2, effort: "Moderate", due: "2026-12-07" },
                { id: 3, who: "u2", due: "2026-12-07" },
            ])
        );
        const first = screen.getByRole("button", { name: "Zed, Mon Dec 7: 2 days of work" });
        expect(first.tabIndex).toBe(0);
        first.focus();
        fireEvent.keyDown(first, { key: "ArrowRight" });
        expect(document.activeElement?.getAttribute("aria-label")).toBe("Zed, Tue Dec 8: no work");
        fireEvent.keyDown(document.activeElement as Element, { key: "ArrowDown" });
        expect(document.activeElement?.getAttribute("aria-label")).toBe("Ben, Tue Dec 8: no work");
        fireEvent.keyDown(document.activeElement as Element, { key: "Home" });
        expect(document.activeElement?.getAttribute("aria-label")).toBe(
            "Ben, Mon Dec 7: 1 day of work"
        );
        expect(first.tabIndex).toBe(-1);
    });

    it("lists what fills a picked tile and starts a task from there", () => {
        const { changeTask, data } = mount(graphOf([{ id: 2, effort: "Moderate" }]));
        const tile = screen.getByRole("button", { name: /^Zed, Mon Dec 7/ });
        fireEvent.click(tile);
        expect(tile.getAttribute("aria-pressed")).toBe("true");
        const panel = screen.getByRole("region", { name: "What fills this tile" });
        expect(within(panel).getByText("Task 2")).toBeTruthy();
        fireEvent.click(within(panel).getByText("Task 2"));
        expect(data.openPreview).toHaveBeenCalledWith(2);
        fireEvent.click(within(panel).getByRole("button", { name: "Start ONB-2" }));
        expect(changeTask).toHaveBeenCalledWith(2, { status: "WIP" });
    });

    it("offers to set a worked-out date", () => {
        mount(graphOf([{ id: 2 }]));
        fireEvent.click(screen.getByRole("button", { name: /^Zed, Mon Dec 7/ }));
        fireEvent.click(screen.getByRole("button", { name: /^Worked-out date/ }));
        // Opens with the date that was shown, so saving sets that one.
        expect(within(screen.getByRole("dialog")).getByDisplayValue("2026-12-07")).toBeTruthy();
    });

    it("offers to free an over-full tile, naming the day and the person", () => {
        const { data } = mount(
            graphOf([
                { id: 2, effort: "Low", due: "2026-12-07" },
                { id: 3, effort: "Low", due: "2026-12-07" },
                { id: 4, who: "u2", due: "2026-12-18" },
            ])
        );
        fireEvent.click(screen.getByRole("button", { name: /^Zed, Mon Dec 7/ }));
        const panel = screen.getByRole("region", { name: "What fills this tile" });
        expect(within(panel).getByText("Free this tile")).toBeTruthy();
        fireEvent.click(within(panel).getByRole("button", { name: /Move ONB-2 to Tue Dec 8/ }));
        expect(data.changeTaskLater).toHaveBeenCalledWith(
            2,
            { dueDate: "2026-12-08" },
            { message: "ONB-2 moved to Tue Dec 8", label: "ONB-2" }
        );
    });

    it("offers nothing on a tile that is not over-full", () => {
        mount(graphOf([{ id: 2, due: "2026-12-07" }]));
        fireEvent.click(screen.getByRole("button", { name: /^Zed, Mon Dec 7/ }));
        expect(screen.queryByText("Free this tile")).toBeNull();
    });
});
