/**
 * MIP-3210: while a dot or the due date line is dragged, the Line map's headline and its finish
 * flag say what the drop would give, not what is saved.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastHost } from "../components/ui/feedback/Toast";
import { __resetToasts } from "../components/ui/feedback/toastStore";
import { resetArchiveStateForTests } from "../features/archive/archiveState";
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

const renderView = (graph = graphOf(), ok = true) => {
    const changeTask = vi.fn().mockResolvedValue(ok);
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
const headline = () => screen.getByTestId("line-map-summary").textContent;
const SAVED = "Finishes Dec 15, 6 working days before the due date";
const dotX = (c: HTMLElement, id: number) =>
    Number(c.querySelector(`[data-dot="${id}"] circle`)!.getAttribute("cx"));
const grip = (c: HTMLElement) => c.querySelector("[data-due-grip]")!;
const gripX = (c: HTMLElement) => Number(grip(c).querySelector("line")!.getAttribute("x1"));
const flagged = (c: HTMLElement) =>
    [...c.querySelectorAll("g[data-stop]")]
        .filter((g) => g.querySelector('[data-testid="finish-flag"]'))
        .map((g) => g.getAttribute("data-stop"));

/** Picks up a task's dot and carries it this many days. */
const drag = (c: HTMLElement, id: number, days: number) => {
    const from = dotX(c, id);
    const day = (dotX(c, 11) - dotX(c, 10)) / 6;
    pointer(c.querySelector(`[data-dot="${id}"]`)!, "down", from);
    pointer(window, "move", from + days * day);
    return from + days * day;
};

// The view reads the clock while a date is dragged: give it the day the schedule is built on.
beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T12:00:00`) });
});
afterEach(() => {
    vi.useRealTimers();
});

beforeEach(() => {
    __resetToasts();
    resetArchiveStateForTests();
});

describe("the Line map headline while a date is dragged", () => {
    it("says the date the drop would give, before anything is sent", () => {
        const { container, changeTask } = renderView();
        expect(headline()).toContain(SAVED);
        drag(container, 11, 10);
        expect(headline()).toContain("Finishes Dec 25, 2 working days after the due date");
        expect(changeTask).not.toHaveBeenCalled();
    });

    it("moves the finish flag to the task the date now comes from", () => {
        const { container } = renderView();
        expect(flagged(container)).toEqual(["11"]);
        drag(container, 10, 9);
        expect(headline()).toContain("Finishes Dec 18");
        expect(flagged(container)).toEqual(["10"]);
    });

    it("goes back on Escape", () => {
        const { container } = renderView();
        drag(container, 11, 10);
        fireEvent.keyDown(window, { key: "Escape" });
        expect(headline()).toContain(SAVED);
        expect(flagged(container)).toEqual(["11"]);
    });

    it("goes back when the save is refused", async () => {
        const { container, changeTask } = renderView(graphOf(), false);
        const at = drag(container, 11, 10);
        pointer(window, "up", at);
        await flush();
        expect(changeTask).toHaveBeenCalledTimes(1);
        expect(headline()).toContain(SAVED);
    });

    it("counts to the due date line where it is held", () => {
        const { container } = renderView();
        const day = (dotX(container, 11) - dotX(container, 10)) / 6;
        const from = gripX(container);
        pointer(grip(container), "down", from);
        pointer(window, "move", from - 10 * day);
        expect(headline()).toContain("Finishes Dec 15, 2 working days after the due date");
        fireEvent.keyDown(window, { key: "Escape" });
        expect(headline()).toContain(SAVED);
    });
});
