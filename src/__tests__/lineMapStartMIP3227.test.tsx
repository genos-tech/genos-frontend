/**
 * Start dates on the Line map (MIP-3227): a saved start and due are the task's span; the start
 * handle saves one date per drop, stops at the due date and has one Undo. One test per rule.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ToastHost } from "../components/ui/feedback/Toast";
import { __resetToasts } from "../components/ui/feedback/toastStore";
import { resetArchiveStateForTests } from "../features/archive/archiveState";
import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule, workSpan } from "../features/tasks/diagram/utils/computeSchedule";
import { layoutLineMap } from "../features/tasks/diagram/utils/layoutLineMap";
import {
    drawnStartDay,
    START_CLEAR_PX,
    startHandleX,
} from "../features/tasks/diagram/utils/lineMapGeometry";
import { milestoneStanding } from "../features/tasks/diagram/utils/milestoneVerdict";
import LineMapView from "../features/tasks/diagram/views/lineMap/LineMapView";
import { buildRunwayRows } from "../features/tasks/diagram/views/runwayRows";
import { I18nProvider } from "../i18n";
import { buildJoyTheme } from "../theme/purplePalette";
import type { TaskTableProps } from "../types/tasks";

vi.mock("../features/tasks/components/TaskMentionHoverCard", () => ({
    TaskMentionHoverCard: () => null,
}));

// Monday.
const TODAY = "2026-12-07";

const row = (id: number, over: Partial<TaskTableProps> = {}) =>
    ({
        id: String(id),
        displayId: `T-${id}`,
        title: `Task ${id}`,
        status: "Open",
        effortLevel: "Extensive",
        startDate: null,
        dueDate: null,
        parentTaskId: id === 1 ? null : "1",
        isMilestone: id === 1,
        projectId: 3,
        ...over,
    }) as unknown as TaskTableProps;

const graphOf = (
    tasks: TaskTableProps[],
    blocks: Array<[number, number]> = [],
    root: Partial<TaskTableProps> = {}
): TaskGraph => ({
    rootTaskId: 1,
    tasks: [row(1, { milestoneId: 4, dueDate: "2026-12-31", ...root }), ...tasks],
    externalTasks: [],
    dependencyEdges: blocks.map(([blockerTaskId, blockedTaskId], i) => ({
        dependencyId: i + 1,
        blockerTaskId,
        blockedTaskId,
        otherStatus: { status: "Open" } as never,
    })),
});

const task = (graph: TaskGraph, id: number) => computeSchedule(graph, TODAY).byId.get(id)!;

describe("start and due are the span", () => {
    it("counts the working days between them and ignores the effort level", () => {
        const t = task(graphOf([row(10, { startDate: "2026-12-10", dueDate: "2026-12-15" })]), 10);
        // Thu, Fri, Mon, Tue: four, not the five of Extensive.
        expect(t).toMatchObject({
            span: true,
            effortDays: 4,
            start: "2026-12-10",
            end: "2026-12-15",
        });
        expect(t.late).toBe(false);
    });

    it("counts a span that lies on days off as one day", () => {
        const t = task(graphOf([row(10, { startDate: "2026-12-12", dueDate: "2026-12-12" })]), 10);
        expect(t).toMatchObject({ effortDays: 1, start: "2026-12-12", end: "2026-12-12" });
    });

    it("counts the project's own working days", () => {
        const graph = {
            ...graphOf([row(10, { startDate: "2026-12-11", dueDate: "2026-12-14" })]),
            workingDays: [1, 2, 3, 4, 5, 6, 7],
        };
        expect(task(graph, 10).effortDays).toBe(4);
    });

    it("keeps a past start, and shades it as the person set it", () => {
        const t = task(graphOf([row(10, { startDate: "2026-12-01", dueDate: "2026-12-09" })]), 10);
        expect(t.start).toBe("2026-12-01");
        expect(workSpan(t)![1] - workSpan(t)![0]).toBe(8);
    });

    it("with one date only, estimates the other end from the effort level", () => {
        const graph = graphOf([
            row(10, { startDate: "2026-12-09" }),
            row(11, { dueDate: "2026-12-18" }),
        ]);
        expect(task(graph, 10)).toMatchObject({
            span: false,
            effortDays: 5,
            start: "2026-12-09",
            end: "2026-12-15",
        });
        expect(task(graph, 11)).toMatchObject({ effortDays: 5, savedStart: null });
        // The handle's place: five working days back from the due date.
        expect(new Date(drawnStartDay(task(graph, 11))! * 86_400_000).toISOString()).toContain(
            "2026-12-14"
        );
    });
});

describe("late, and waiting on others", () => {
    const blocker = (due: string) => row(10, { dueDate: due });
    const waiting = row(11, { startDate: "2026-12-10", dueDate: "2026-12-16" });

    it("shows a blocker that ends inside the span as an overlap, not late", () => {
        const t = task(graphOf([blocker("2026-12-11"), waiting], [[10, 11]]), 11);
        expect(t).toMatchObject({
            start: "2026-12-10",
            end: "2026-12-16",
            late: false,
            overlapping: [10],
            overlapUntil: "2026-12-11",
        });
    });

    it("is late once the blocker leaves no working day before the due date", () => {
        const t = task(graphOf([blocker("2026-12-16"), waiting], [[10, 11]]), 11);
        expect(t).toMatchObject({ pushed: true, late: true, overdue: false, end: "2026-12-17" });
        expect(t.spareDays).toBeLessThan(0);
    });

    it("shows the overlap for a start date alone, too", () => {
        const t = task(
            graphOf([blocker("2026-12-18"), row(11, { startDate: "2026-12-10" })], [[10, 11]]),
            11
        );
        expect(t).toMatchObject({ start: "2026-12-10", overlapping: [10], late: false });
    });

    it("counts a blocker as pushing a task whose due date has passed", () => {
        const t = task(
            graphOf(
                [
                    blocker("2026-12-18"),
                    row(11, { startDate: "2026-12-01", dueDate: "2026-12-04" }),
                ],
                [[10, 11]]
            ),
            11
        );
        expect(t).toMatchObject({ pushed: true, late: true, overdue: true });
    });

    it("is late when the start date is after the due date", () => {
        const t = task(graphOf([row(10, { startDate: "2026-12-16", dueDate: "2026-12-10" })]), 10);
        expect(t).toMatchObject({ startsAfterDue: true, late: true, span: false });
        expect(t.end! > "2026-12-16").toBe(true);
    });

    it("asks a blocker to end only before a span task's last day", () => {
        const s = computeSchedule(
            graphOf([blocker("2026-12-11"), waiting], [[10, 11]], { dueDate: "2026-12-16" }),
            TODAY
        );
        expect(s.byId.get(10)!.latestEnd).toBe("2026-12-15");
    });
});

describe("milestones and Runway", () => {
    it("a milestone's start moves none of its tasks", () => {
        const tasks = [row(10, { dueDate: "2026-12-18" })];
        const before = task(graphOf(tasks), 10);
        const after = task(graphOf(tasks, [], { startDate: "2026-12-15" }), 10);
        expect(after).toEqual(before);
        const standing = milestoneStanding(
            row(1, { startDate: "2026-12-15", dueDate: "2026-12-31" }),
            tasks,
            [],
            TODAY,
            null
        );
        expect(standing.savedStart).toBe("2026-12-15");
    });

    it("marks an Open task whose start date passed, and no started or unset one", () => {
        const graph = graphOf([
            row(10, { startDate: "2026-12-01", dueDate: "2026-12-18" }),
            row(11, { startDate: "2026-12-01", dueDate: "2026-12-18", status: "WIP" }),
            row(12, { dueDate: "2026-12-18" }),
            row(13, { startDate: TODAY, dueDate: "2026-12-18" }),
        ]);
        const rows = buildRunwayRows(graph, computeSchedule(graph, TODAY), true);
        expect(rows.filter((r) => r.shouldHaveStarted).map((r) => r.taskId)).toEqual([10]);
    });
});

describe("the handle's place", () => {
    it("stands at the start, and beside the dot on a one-day task", () => {
        expect(startHandleX(100, 200, false)).toBe(100);
        expect(startHandleX(200, 200, false)).toBe(200 - START_CLEAR_PX);
        expect(startHandleX(200, 200, true)).toBe(200 + START_CLEAR_PX);
    });
});

// ---- the view ----

const viewGraph = () =>
    graphOf(
        [
            row(10, { startDate: "2026-12-09", dueDate: "2026-12-15" }),
            row(11, { dueDate: "2026-12-18", effortLevel: "High" }),
        ],
        [],
        { dueDate: "2026-12-23" }
    );

const renderView = (graph = viewGraph()) => {
    const changeTask = vi.fn().mockResolvedValue(true);
    const data = { graph, changeTask, openPreview: vi.fn() } as unknown as TaskGraphData;
    const view = render(
        <CssVarsProvider theme={buildJoyTheme("purple")}>
            <I18nProvider>
                <LineMapView data={data} schedule={computeSchedule(graph, TODAY)} hideClosed />
                <ToastHost />
            </I18nProvider>
        </CssVarsProvider>
    );
    return { ...view, changeTask };
};

const pointer = (el: EventTarget, type: string, x: number) => {
    const event = new MouseEvent(`pointer${type}`, {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX: x,
        clientY: 50,
    });
    Object.defineProperty(event, "pointerType", { value: "mouse" });
    act(() => void el.dispatchEvent(event));
};
const flush = () => act(async () => {});
const handle = (c: HTMLElement, id: number) => c.querySelector(`[data-start-handle="${id}"]`)!;
const cx = (el: Element) => Number(el.querySelector(".start-dot")!.getAttribute("cx"));
const dot = (c: HTMLElement, id: number) =>
    Number(c.querySelector(`[data-dot="${id}"] circle`)!.getAttribute("cx"));
/** Dec 15 to Dec 18. */
const dayPx = (c: HTMLElement) => (dot(c, 11) - dot(c, 10)) / 3;

beforeEach(() => {
    __resetToasts();
    resetArchiveStateForTests();
});

describe("the start handle", () => {
    it("is filled where a start is set and hollow where it is estimated", () => {
        const { container } = renderView();
        expect(handle(container, 10).getAttribute("data-saved")).toBe("true");
        expect(handle(container, 11).getAttribute("data-saved")).toBe("false");
        expect(handle(container, 10).querySelector("title")!.textContent).toBe(
            "Drag to set the start date"
        );
    });

    it("saves one new start on the drop, and Undo puts the old one back", async () => {
        const { container, changeTask } = renderView();
        const from = cx(handle(container, 10));
        const day = dayPx(container);
        pointer(handle(container, 10), "down", from);
        pointer(window, "move", from + 2 * day);
        expect(changeTask).not.toHaveBeenCalled();
        expect(screen.getByTestId("line-map-move").textContent).toBe(
            "Starts Dec 11 · Finishes Dec 15"
        );
        pointer(window, "up", from + 2 * day);
        await flush();
        expect(changeTask.mock.calls).toEqual([[10, { startDate: "2026-12-11" }]]);
        fireEvent.click(screen.getByRole("button", { name: "Undo" }));
        await flush();
        expect(changeTask).toHaveBeenLastCalledWith(10, { startDate: "2026-12-09" });
    });

    it("stops at the due date", async () => {
        const { container, changeTask } = renderView();
        const from = cx(handle(container, 10));
        pointer(handle(container, 10), "down", from);
        pointer(window, "move", from + 30 * dayPx(container));
        pointer(window, "up", from + 30 * dayPx(container));
        await flush();
        expect(changeTask.mock.calls).toEqual([[10, { startDate: "2026-12-15" }]]);
    });

    it("stops the due date at the start", async () => {
        const { container, changeTask } = renderView();
        const stop = container.querySelector('[data-stop="10"]')!;
        for (let i = 0; i < 9; i++)
            fireEvent.keyDown(stop, { key: "ArrowLeft", shiftKey: i === 0 });
        fireEvent.keyDown(stop, { key: "Enter" });
        await flush();
        expect(changeTask.mock.calls).toEqual([[10, { dueDate: "2026-12-09" }]]);
    });

    it("moves by Shift with an arrow and saves on Enter", async () => {
        const { container, changeTask } = renderView();
        const el = handle(container, 10);
        fireEvent.keyDown(el, { key: "ArrowLeft", shiftKey: true });
        fireEvent.keyDown(el, { key: "Enter" });
        await flush();
        expect(changeTask.mock.calls).toEqual([[10, { startDate: "2026-12-08" }]]);
        expect(screen.getByRole("button", { name: "Undo" })).toBeTruthy();
    });

    it("sets a start where none was saved, and Undo clears it", async () => {
        const { container, changeTask } = renderView();
        const el = handle(container, 11);
        fireEvent.keyDown(el, { key: "ArrowLeft", shiftKey: true });
        fireEvent.keyDown(el, { key: "Enter" });
        await flush();
        expect(changeTask.mock.calls).toEqual([[11, { startDate: "2026-12-15" }]]);
        fireEvent.click(screen.getByRole("button", { name: "Undo" }));
        await flush();
        expect(changeTask).toHaveBeenLastCalledWith(11, { startDate: null });
    });

    it("sets the milestone's own start from its mark", async () => {
        const { changeTask } = renderView(
            graphOf([row(10, { dueDate: "2026-12-18" })], [], {
                dueDate: "2026-12-23",
                startDate: "2026-12-09",
            })
        );
        const words = screen.getByRole("button", { name: "Starts Dec 9" });
        fireEvent.keyDown(words, { key: "ArrowRight", shiftKey: true });
        fireEvent.keyDown(words, { key: "Enter" });
        await flush();
        expect(changeTask.mock.calls).toEqual([[1, { startDate: "2026-12-10" }]]);
    });
});

describe("a task that runs beside what it waits on", () => {
    it("is drawn on another line, joined by a link", () => {
        const graph = graphOf(
            [
                row(10, { dueDate: "2026-12-11" }),
                row(11, { startDate: "2026-12-10", dueDate: "2026-12-16" }),
            ],
            [[10, 11]]
        );
        const map = layoutLineMap(computeSchedule(graph, TODAY));
        expect(map.stopByTaskId.get(10)!.line).not.toBe(map.stopByTaskId.get(11)!.line);
        expect(map.links).toEqual([expect.objectContaining({ fromTaskId: 10, toTaskId: 11 })]);
    });
});
