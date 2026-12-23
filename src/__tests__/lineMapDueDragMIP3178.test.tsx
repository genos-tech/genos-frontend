/**
 * Dragging the due date line (MIP-3178): one save per drop, none on cancel, Undo, the keys, and
 * a milestone's date written on the milestone. Layout in a real browser is checked there.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastHost } from "../components/ui/feedback/Toast";
import { __resetToasts } from "../components/ui/feedback/toastStore";
import { resetArchiveStateForTests } from "../features/archive/archiveState";
import { milestoneDateTarget } from "../features/tasks/diagram/components/taskFlowCanvasHelpers";
import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule } from "../features/tasks/diagram/utils/computeSchedule";
import LineMapView from "../features/tasks/diagram/views/lineMap/LineMapView";
import { I18nProvider } from "../i18n";
import { buildJoyTheme } from "../theme/purplePalette";
import type { TaskTableProps } from "../types/tasks";

const TODAY = "2026-12-07";

const row = (id: number, due: string, over: Partial<TaskTableProps> = {}) =>
    ({
        id: String(id),
        displayId: `T-${id}`,
        title: `Task ${id}`,
        status: "Open",
        effortLevel: "Low",
        dueDate: due,
        parentTaskId: null,
        isMilestone: false,
        projectId: 3,
        ...over,
    }) as unknown as TaskTableProps;

const graphOf = (rootStatus = "Open"): TaskGraph => ({
    rootTaskId: 1,
    tasks: [
        row(1, "2026-12-23", { isMilestone: true, milestoneId: 4, status: rootStatus }),
        row(10, "2026-12-09"),
        row(11, "2026-12-15"),
    ],
    externalTasks: [],
    dependencyEdges: [],
});

const renderView = (graph = graphOf()) => {
    const changeTask = vi.fn().mockResolvedValue(true);
    const data = { graph, changeTask, openPreview: vi.fn() } as unknown as TaskGraphData;
    const view = render(
        <CssVarsProvider theme={buildJoyTheme("purple")}>
            <I18nProvider>
                <LineMapView
                    data={data}
                    hideClosed={false}
                    schedule={computeSchedule(graph, TODAY)}
                />
                <ToastHost />
            </I18nProvider>
        </CssVarsProvider>
    );
    return { ...view, changeTask };
};

/** jsdom keeps no `pointerType` on its pointer events. */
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
const grip = (c: HTMLElement) => c.querySelector("[data-due-grip]")!;
const gripX = (c: HTMLElement) => Number(grip(c).querySelector("line")!.getAttribute("x1"));
const label = () => screen.getByTestId("due-mark-label").textContent;
/** A day is this wide on the map the tests draw (no width: the narrowest). */
const dayPx = (c: HTMLElement) => {
    const x = (id: number) =>
        Number(c.querySelector(`[data-dot="${id}"] circle`)!.getAttribute("cx"));
    return (x(11) - x(10)) / 6;
};

beforeEach(() => {
    // The view reads today from the clock: without this the test fails from the milestone's due day.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T12:00:00`) });
    __resetToasts();
    resetArchiveStateForTests();
});

afterEach(() => {
    vi.useRealTimers();
});

describe("dragging the due date line", () => {
    it("saves one new date on the drop, and Undo puts the old one back", async () => {
        const { container, changeTask } = renderView();
        const from = gripX(container);
        const day = dayPx(container);
        pointer(grip(container), "down", from);
        pointer(window, "move", from - 3 * day);
        expect(label()).toBe("Due Dec 20");
        expect(screen.getByTestId("due-landing")).toBeTruthy();
        expect(changeTask).not.toHaveBeenCalled();
        pointer(window, "up", from - 3 * day);
        await flush();
        expect(changeTask.mock.calls).toEqual([[1, { dueDate: "2026-12-20" }]]);
        fireEvent.click(screen.getByRole("button", { name: "Undo" }));
        await flush();
        expect(changeTask).toHaveBeenLastCalledWith(1, { dueDate: "2026-12-23" });
    });

    it("saves nothing on Escape, or dropped where it was", async () => {
        const { container, changeTask } = renderView();
        const from = gripX(container);
        pointer(grip(container), "down", from);
        pointer(window, "move", from - 3 * dayPx(container));
        fireEvent.keyDown(window, { key: "Escape" });
        pointer(window, "up", from);
        expect(label()).toBe("Due Dec 23");
        await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
        pointer(grip(container), "down", from);
        pointer(window, "move", from - 3 * dayPx(container));
        pointer(window, "move", from);
        pointer(window, "up", from);
        await flush();
        expect(changeTask).not.toHaveBeenCalled();
    });

    it("moves by Shift with an arrow on its words, and saves on Enter", async () => {
        const { changeTask } = renderView();
        const words = screen.getByRole("button", { name: "Due Dec 23" });
        fireEvent.keyDown(words, { key: "ArrowRight", shiftKey: true });
        fireEvent.keyDown(words, { key: "ArrowRight" });
        expect(label()).toBe("Due Dec 25");
        fireEvent.keyDown(words, { key: "Enter" });
        await flush();
        expect(changeTask.mock.calls).toEqual([[1, { dueDate: "2026-12-25" }]]);
    });

    it("is not offered for a closed milestone", () => {
        const { container } = renderView(graphOf("Closed"));
        expect(label()).toBe("Due Dec 23");
        expect(container.querySelector("[data-due-grip]")).toBeNull();
        expect(container.querySelector("[data-due-handle]")).toBeNull();
    });
});

describe("where a date edit is written", () => {
    const milestone = { isMilestone: true, milestoneId: 4 };

    it("is the milestone's own record for a milestone, whatever the graph", () => {
        expect(milestoneDateTarget(milestone, { dueDate: "2026-12-25" })).toBe(4);
        expect(milestoneDateTarget(milestone, { startDate: null })).toBe(4);
    });

    it("stays the task row's for a task, and for any other edit", () => {
        expect(milestoneDateTarget(milestone, { title: "x" })).toBeNull();
        expect(milestoneDateTarget({ isMilestone: false }, { dueDate: "2026-12-25" })).toBeNull();
    });
});
