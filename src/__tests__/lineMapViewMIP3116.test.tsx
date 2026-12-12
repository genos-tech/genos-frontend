/**
 * The Line map view (MIP-3116): label placement on the 12, 40 and 120 task sets, the axis, and
 * the view's keyboard, names and "show the rest". Layout in a real browser (1440 and 390 px,
 * light and dark, `ja` and `ar`) is checked by screenshot, not here: jsdom has no layout.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule, type Schedule } from "../features/tasks/diagram/utils/computeSchedule";
import { layoutLineMap } from "../features/tasks/diagram/utils/layoutLineMap";
import {
    buildAxis,
    isWeekend,
    labelWidth,
    mondayOf,
    placeLabels,
    workStartDay,
    xOfDay,
} from "../features/tasks/diagram/utils/lineMapGeometry";
import LineMapView from "../features/tasks/diagram/views/lineMap/LineMapView";
import { I18nProvider } from "../i18n";
import { buildJoyTheme } from "../theme/purplePalette";
import type { TaskTableProps } from "../types/tasks";

vi.mock("../features/tasks/components/card/parts", () => ({
    AssigneeAvatar: ({ name }: { name?: string | null }) => <span>{name}</span>,
}));

const TODAY = "2026-12-07";

/** `n` tasks in chains of `chainLen`, a link between neighbours; every 5th task has a due date. */
const makeGraph = (n: number, chainLen: number, due = "2027-02-26"): TaskGraph => {
    const tasks: TaskTableProps[] = [
        {
            id: "1",
            displayId: "M-1",
            title: "Milestone",
            status: "Open",
            effortLevel: null,
            dueDate: due,
            isMilestone: true,
            parentTaskId: null,
        } as unknown as TaskTableProps,
    ];
    const deps: TaskGraph["dependencyEdges"] = [];
    for (let i = 0; i < n; i++) {
        const id = 10 + i;
        tasks.push({
            id: String(id),
            displayId: `T-${id}`,
            title: `Task number ${id}`,
            status: "Open",
            effortLevel: ["Low", "Moderate", "High"][i % 3],
            dueDate: i % 5 === 0 ? due : null,
            assigneeId: "u1",
            assigneeName: "Aiko",
            parentTaskId: null,
            isMilestone: false,
        } as unknown as TaskTableProps);
        if (i % chainLen !== 0)
            deps.push({
                dependencyId: i,
                blockerTaskId: id - 1,
                blockedTaskId: id,
                otherStatus: { status: "Open" } as never,
            });
    }
    return { rootTaskId: 1, tasks, externalTasks: [], dependencyEdges: deps };
};

const dataOf = (graph: TaskGraph): TaskGraphData =>
    ({
        graph,
        changeTask: vi.fn(async () => true),
        openPreview: vi.fn(),
    }) as unknown as TaskGraphData;

describe("label placement", () => {
    it.each([12, 40, 120])("leaves no two labels overlapping with %i tasks", (n) => {
        const schedule = computeSchedule(makeGraph(n, 6), TODAY);
        const map = layoutLineMap(schedule);
        const axis = buildAxis(map, map.lines.length, null, 1200, false);
        const inputs = map.stops.map((s) => ({
            taskId: s.taskId,
            row: map.lines[s.line].row,
            x: xOfDay(axis, s.day),
            text: `T-${s.taskId}`,
            prefer: s.labelSide,
        }));
        const placed = placeLabels(inputs);
        const rects = inputs
            .filter((i) => placed.get(i.taskId))
            .map((i) => ({ ...i, ...placed.get(i.taskId)! }));
        for (const a of rects)
            for (const b of rects) {
                if (a.taskId >= b.taskId || a.row !== b.row) continue;
                if (a.side !== b.side || a.level !== b.level) continue;
                const w = labelWidth(a.text) / 2 + labelWidth(b.text) / 2;
                expect(Math.abs(a.x - b.x), `${a.taskId} and ${b.taskId}`).toBeGreaterThanOrEqual(
                    w
                );
            }
        // Most stops keep a label on the small sets.
        if (n === 12) expect(rects.length).toBe(inputs.length);
    });

    it("puts a stop's label on the preferred side when it is free", () => {
        const placed = placeLabels([
            { taskId: 1, row: 0, x: 100, text: "T-1", prefer: "below" },
            { taskId: 2, row: 0, x: 104, text: "T-2", prefer: "below" },
        ]);
        expect(placed.get(1)).toEqual({ side: "below", level: 0 });
        expect(placed.get(2)).toEqual({ side: "above", level: 0 });
    });
});

describe("days of work", () => {
    it("draws the working days before the finish, not the whole wait", () => {
        // Epoch day 4 is a Monday: a 3-day task ending Wednesday (6) starts Monday (4).
        expect(workStartDay(6, 3, 0)).toBe(4);
        // Over a weekend: ending Monday (11), 2 days of work start the Friday before (8).
        expect(workStartDay(11, 2, 0)).toBe(8);
        // Never before the earliest start.
        expect(workStartDay(11, 5, 10)).toBe(10);
        expect(workStartDay(11, 1, 0)).toBe(11);
    });
});

describe("the axis", () => {
    it("fits a short milestone and scrolls a long one by weeks", () => {
        const short = layoutLineMap(computeSchedule(makeGraph(6, 3, "2026-12-11"), TODAY));
        const long = layoutLineMap(computeSchedule(makeGraph(60, 20), TODAY));
        expect(buildAxis(short, short.lines.length, null, 900, false).weekly).toBe(false);
        const a = buildAxis(long, long.lines.length, null, 900, false);
        expect(a.weekly).toBe(true);
        expect(a.width).toBeGreaterThan(900);
    });

    it("mirrors time for a right-to-left language", () => {
        const map = layoutLineMap(computeSchedule(makeGraph(6, 3, "2026-12-11"), TODAY));
        const ltr = buildAxis(map, map.lines.length, null, 900, false);
        const rtl = buildAxis(map, map.lines.length, null, 900, true);
        const d = ltr.firstDay + 5;
        expect(xOfDay(ltr, d) + xOfDay(rtl, d)).toBeCloseTo(ltr.width);
        expect(xOfDay(rtl, d + 1)).toBeLessThan(xOfDay(rtl, d));
    });

    it("knows Mondays and weekends (epoch day 4 is a Monday)", () => {
        expect(mondayOf(4)).toBe(4);
        expect(mondayOf(10)).toBe(4);
        expect(isWeekend(9)).toBe(true);
        expect(isWeekend(8)).toBe(false);
    });
});

const renderView = (schedule: Schedule, graph: TaskGraph, data = dataOf(graph)) =>
    render(
        <CssVarsProvider theme={buildJoyTheme("purple")}>
            <I18nProvider>
                <LineMapView data={data} hideClosed={false} schedule={schedule} />
            </I18nProvider>
        </CssVarsProvider>
    );

describe("LineMapView", () => {
    it("names each stop with title, date and spare days, and picking one fills the panel", () => {
        const graph = makeGraph(12, 4);
        const data = dataOf(graph);
        renderView(computeSchedule(graph, TODAY), graph, data);
        const stops = screen.getAllByRole("button", { name: /Task number/ });
        expect(stops.length).toBeGreaterThan(0);
        expect(stops[0].getAttribute("aria-label")).toMatch(/T-\d+, Task number \d+, .+/);
        fireEvent.click(stops[0]);
        const panel = screen.getByTestId("line-map-panel");
        expect(panel.textContent).toContain("Task number");
        fireEvent.click(screen.getByRole("button", { name: "Open task" }));
        expect(data.openPreview).toHaveBeenCalled();
    });

    it("starts an open task through changeTask", () => {
        const graph = makeGraph(4, 4);
        const data = dataOf(graph);
        renderView(computeSchedule(graph, TODAY), graph, data);
        fireEvent.click(screen.getAllByRole("button", { name: /Task number/ })[0]);
        fireEvent.click(screen.getByRole("button", { name: "Start" }));
        expect(data.changeTask).toHaveBeenCalledWith(expect.any(Number), { status: "WIP" });
    });

    it("cuts at 12 lines and shows the rest in place", () => {
        const graph = makeGraph(40, 2); // 20 chains of 2
        renderView(computeSchedule(graph, TODAY), graph);
        const before = screen.getAllByRole("button", { name: /Task number/ }).length;
        fireEvent.click(screen.getByRole("button", { name: /Show \d+ more lines/ }));
        const after = screen.getAllByRole("button", { name: /Task number/ }).length;
        expect(after).toBeGreaterThan(before);
        expect(screen.getByRole("button", { name: "Show fewer lines" })).toBeTruthy();
    });

    it("keeps the keyboard's place after Clear, and keeps one stop in the Tab order", () => {
        const graph = makeGraph(40, 2);
        const { container } = renderView(computeSchedule(graph, TODAY), graph);
        const tabStops = () => container.querySelectorAll('[data-stop][tabindex="0"]');
        fireEvent.click(screen.getByRole("button", { name: /Show \d+ more lines/ }));
        const all = screen.getAllByRole("button", { name: /Task number/ });
        const last = all[all.length - 1];
        fireEvent.click(last);
        fireEvent.click(screen.getByRole("button", { name: "Clear" }));
        expect(document.activeElement).toBe(last);
        fireEvent.click(last);
        fireEvent.click(screen.getByRole("button", { name: "Show fewer lines" }));
        expect(tabStops()).toHaveLength(1);
    });

    it("says so when there is nothing to draw", () => {
        const graph = makeGraph(0, 1);
        renderView(computeSchedule(graph, TODAY), graph);
        expect(screen.getByText("No open tasks to draw")).toBeTruthy();
    });

    it("explains the legend words and the panel's figures in a tooltip", async () => {
        const graph = makeGraph(12, 4);
        renderView(computeSchedule(graph, TODAY), graph);
        fireEvent.click(screen.getByText("Lines and stops"));
        expect((await screen.findByRole("tooltip")).textContent).toContain(
            "Each line is a chain of tasks"
        );
    });

    it("shows one tooltip for the focused stop, saying what its date and spare days mean", async () => {
        const graph = makeGraph(12, 4);
        renderView(computeSchedule(graph, TODAY), graph);
        fireEvent.focus(screen.getAllByRole("button", { name: /Task number/ })[0]);
        const tip = await screen.findByRole("tooltip");
        expect(tip.textContent).toMatch(/Task number \d+/);
        expect(tip.textContent).toMatch(/(Spare days|Days over):/);
    });
});
