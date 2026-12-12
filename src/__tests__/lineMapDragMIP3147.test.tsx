/**
 * Dragging a dot on the Line map to change its due date (MIP-3147): nothing is sent while the
 * dot moves, one update on drop, none on cancel, and Undo puts the old value back. jsdom has no
 * layout, so the map is at its narrowest day (34px) and the real look is checked by screenshot.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastHost } from "../components/ui/feedback/Toast";
import { __resetToasts } from "../components/ui/feedback/toastStore";
import { markProjectArchived, resetArchiveStateForTests } from "../features/archive/archiveState";
import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule } from "../features/tasks/diagram/utils/computeSchedule";
import { previewSchedule } from "../features/tasks/diagram/utils/previewSchedule";
import LineMapView from "../features/tasks/diagram/views/lineMap/LineMapView";
import { I18nProvider } from "../i18n";
import { buildJoyTheme } from "../theme/purplePalette";
import type { TaskTableProps } from "../types/tasks";

vi.mock("../features/tasks/components/card/parts", () => ({
    AssigneeAvatar: ({ name }: { name?: string | null }) => <span>{name}</span>,
}));
vi.mock("../features/tasks/components/TaskMentionHoverCard", () => ({
    TaskMentionHoverCard: () => <div data-testid="task-card" />,
}));

const TODAY = "2026-12-07"; // a Monday
const DAY = 34;

const row = (id: number, due: string | null) =>
    ({
        id: String(id),
        displayId: `T-${id}`,
        title: `Task number ${id}`,
        status: "Open",
        effortLevel: "Low",
        dueDate: due,
        parentTaskId: null,
        isMilestone: false,
        projectId: 3,
    }) as unknown as TaskTableProps;

/** 10 (due Dec 9) blocks 11 (no due date). */
const graphOf = (): TaskGraph => ({
    rootTaskId: 1,
    tasks: [
        { ...row(1, "2026-12-30"), isMilestone: true } as TaskTableProps,
        row(10, "2026-12-09"),
        row(11, null),
    ],
    externalTasks: [],
    dependencyEdges: [
        {
            dependencyId: 1,
            blockerTaskId: 10,
            blockedTaskId: 11,
            otherStatus: { status: "Open" } as never,
        },
    ],
});

const dataOf = (graph: TaskGraph, ok = true): TaskGraphData =>
    ({
        graph,
        changeTask: vi.fn().mockResolvedValue(ok),
        openPreview: vi.fn(),
    }) as unknown as TaskGraphData;

const renderView = (data = dataOf(graphOf())) => {
    const schedule = computeSchedule(data.graph!, TODAY);
    const view = render(
        <CssVarsProvider theme={buildJoyTheme("purple")}>
            <I18nProvider>
                <LineMapView data={data} hideClosed={false} schedule={schedule} />
                <ToastHost />
            </I18nProvider>
        </CssVarsProvider>
    );
    return { ...view, data, changeTask: data.changeTask as ReturnType<typeof vi.fn> };
};

/** jsdom keeps no `pointerType` on its pointer events. */
const pointer = (
    el: EventTarget,
    type: "down" | "move" | "up" | "cancel",
    x: number,
    pointerType = "mouse"
) => {
    const event = new MouseEvent(`pointer${type}`, {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX: x,
        clientY: 50,
    });
    Object.defineProperty(event, "pointerType", { value: pointerType });
    act(() => void el.dispatchEvent(event));
};

const stop = (c: HTMLElement, id: number) => c.querySelector(`g[data-stop="${id}"]`) as Element;
const dot = (c: HTMLElement, id: number) => c.querySelector(`[data-dot="${id}"]`) as Element;
const cx = (c: HTMLElement, id: number) =>
    Number(dot(c, id).querySelector("circle")!.getAttribute("cx"));
const flush = () => act(async () => {});

beforeEach(() => {
    __resetToasts();
    resetArchiveStateForTests();
});
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("previewSchedule", () => {
    it("works out the chain with one due date changed, and leaves the graph alone", () => {
        const graph = graphOf();
        const before = computeSchedule(graph, TODAY);
        const next = previewSchedule(graph, before, 10, "2026-12-16");
        expect(next.byId.get(10)!.end).toBe("2026-12-16");
        expect(next.byId.get(11)!.end! > "2026-12-16").toBe(true);
        expect(graph.tasks[1].dueDate).toBe("2026-12-09");
    });
});

describe("dragging a dot", () => {
    it("saves when the release does not bubble past the dialog, as in the app", async () => {
        const { container, changeTask } = renderView();
        // ModalFrame stops pointer events at its root.
        container.addEventListener("pointerup", (e) => e.stopPropagation());

        pointer(dot(container, 10), "down", 200);
        pointer(window, "move", 200 + 2 * DAY);
        pointer(dot(container, 10), "up", 200 + 2 * DAY);
        await flush();

        expect(changeTask).toHaveBeenCalledTimes(1);
        expect(changeTask).toHaveBeenLastCalledWith(10, { dueDate: "2026-12-11" });
    });

    it("sends nothing while dragging, one update on drop, and Undo restores", async () => {
        const { container, changeTask } = renderView();
        const start = cx(container, 10);
        const held = cx(container, 11);

        pointer(dot(container, 10), "down", 200);
        pointer(window, "move", 200 + DAY);
        pointer(window, "move", 200 + 2 * DAY);
        expect(screen.getByTestId("line-map-move").textContent).toBe("Due Dec 11");
        expect(cx(container, 10)).toBeCloseTo(start + 2 * DAY);
        expect(cx(container, 11)).toBeGreaterThan(held); // the chain follows, as a preview
        expect(changeTask).not.toHaveBeenCalled();

        pointer(window, "up", 200 + 2 * DAY);
        await flush();
        expect(changeTask).toHaveBeenCalledTimes(1);
        expect(changeTask).toHaveBeenLastCalledWith(10, { dueDate: "2026-12-11" });
        expect(screen.getByText("Due date moved to Dec 11")).toBeTruthy();

        fireEvent.click(screen.getByRole("button", { name: "Undo" }));
        await flush();
        expect(changeTask).toHaveBeenCalledTimes(2);
        expect(changeTask).toHaveBeenLastCalledWith(10, { dueDate: "2026-12-09" });
    });

    it("gives a worked-out date its first due date, and Undo clears it", async () => {
        const { container, changeTask } = renderView();
        pointer(dot(container, 11), "down", 300);
        pointer(window, "move", 300 + DAY);
        pointer(window, "up", 300 + DAY);
        await flush();
        expect(changeTask).toHaveBeenCalledTimes(1);
        expect(screen.getByText(/^Due date set to Dec \d+$/)).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Undo" }));
        await flush();
        expect(changeTask).toHaveBeenLastCalledWith(11, { dueDate: null });
    });

    it("does not pick the task when the drag ends on it", async () => {
        const { container } = renderView();
        pointer(dot(container, 10), "down", 200);
        pointer(window, "move", 200 + DAY);
        pointer(window, "up", 200 + DAY);
        fireEvent.click(stop(container, 10));
        await flush();
        expect(screen.queryByTestId("line-map-panel")).toBeNull();
    });

    it("sends nothing when the dot is dropped where it was, and a click still picks", async () => {
        const { container, changeTask } = renderView();
        pointer(dot(container, 10), "down", 200);
        pointer(window, "move", 200 + DAY);
        pointer(window, "move", 202);
        pointer(window, "up", 202);
        await flush();
        expect(changeTask).not.toHaveBeenCalled();

        await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
        pointer(dot(container, 10), "down", 200);
        pointer(window, "up", 200);
        fireEvent.click(stop(container, 10));
        expect(screen.getByTestId("line-map-panel")).toBeTruthy();
        expect(changeTask).not.toHaveBeenCalled();
    });

    it("cancels on Escape with no update and the dot back, keeping the dialog open", async () => {
        const { container, changeTask } = renderView();
        const outer = vi.fn();
        window.addEventListener("keydown", outer);
        const start = cx(container, 10);
        pointer(dot(container, 10), "down", 200);
        pointer(window, "move", 200 + 3 * DAY);
        fireEvent.keyDown(document.body, { key: "Escape" });
        window.removeEventListener("keydown", outer);
        expect(outer).not.toHaveBeenCalled();
        pointer(window, "up", 200 + 3 * DAY);
        await flush();
        expect(changeTask).not.toHaveBeenCalled();
        expect(cx(container, 10)).toBeCloseTo(start);
        expect(screen.queryByTestId("line-map-move")).toBeNull();
    });

    it("puts the dot back when the save is refused, with no Undo to offer", async () => {
        // The reason the data layer keeps for a refused write is shown on the map.
        const { container, changeTask } = renderView({
            ...dataOf(graphOf(), false),
            error: "This project is read-only.",
        });
        expect(screen.getByRole("alert").textContent).toContain("This project is read-only.");
        const start = cx(container, 10);
        pointer(dot(container, 10), "down", 200);
        pointer(window, "move", 200 + 2 * DAY);
        pointer(window, "up", 200 + 2 * DAY);
        await flush();
        expect(changeTask).toHaveBeenCalledTimes(1);
        expect(cx(container, 10)).toBeCloseTo(start);
        expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    });

    it("leaves a plain swipe to the scroll, and drags after a long press", async () => {
        vi.useFakeTimers();
        const { container, changeTask } = renderView();
        pointer(dot(container, 10), "down", 200, "touch");
        pointer(window, "move", 260, "touch");
        act(() => void vi.advanceTimersByTime(1000));
        pointer(window, "up", 260, "touch");
        expect(changeTask).not.toHaveBeenCalled();
        expect(screen.queryByTestId("line-map-move")).toBeNull();

        pointer(dot(container, 10), "down", 200, "touch");
        act(() => void vi.advanceTimersByTime(500));
        expect(screen.getByTestId("line-map-move")).toBeTruthy();
        pointer(window, "move", 200 + DAY, "touch");
        pointer(window, "up", 200 + DAY, "touch");
        await flush();
        expect(changeTask).toHaveBeenCalledTimes(1);
        expect(changeTask).toHaveBeenLastCalledWith(10, { dueDate: "2026-12-10" });
    });

    it("does not drag in an archived project, and says why", async () => {
        markProjectArchived({ projectId: 3 } as never, true);
        const { container, changeTask } = renderView();
        expect(dot(container, 10).textContent).toContain("archived");
        pointer(dot(container, 10), "down", 200);
        pointer(window, "move", 200 + 2 * DAY);
        pointer(window, "up", 200 + 2 * DAY);
        fireEvent.keyDown(stop(container, 10), { key: "ArrowRight", shiftKey: true });
        fireEvent.keyDown(stop(container, 10), { key: "Enter" });
        await flush();
        expect(changeTask).not.toHaveBeenCalled();
    });
});

describe("what the preview promises", () => {
    it("says where a task held before its blocker would really finish", () => {
        const graph = graphOf();
        graph.tasks[2] = { ...graph.tasks[2], dueDate: "2026-12-15" };
        const { container } = renderView(dataOf(graph));
        pointer(dot(container, 11), "down", 500);
        pointer(window, "move", 500 - 7 * DAY);
        // Due Dec 8, but it waits on a task that ends Dec 9.
        expect(screen.getByTestId("line-map-move").textContent).toBe(
            "Due Dec 8 · Finishes Dec 10"
        );
    });

    it("keeps a click that slipped a few pixels a click", async () => {
        const { container, changeTask } = renderView();
        pointer(dot(container, 10), "down", 200);
        pointer(window, "move", 206);
        pointer(window, "up", 206);
        fireEvent.click(stop(container, 10));
        await flush();
        expect(changeTask).not.toHaveBeenCalled();
        expect(screen.getByTestId("line-map-panel")).toBeTruthy();
    });

    it("drops a move when the map turns upright under it", async () => {
        const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get");
        width.mockReturnValue(900);
        let turn: () => void = () => {};
        vi.stubGlobal(
            "ResizeObserver",
            class {
                constructor(private cb: (entries: unknown[]) => void) {}
                observe(el: Element) {
                    const before = turn;
                    turn = () => {
                        before();
                        if (el.isConnected) this.cb([{ contentRect: { width: 390 } }]);
                    };
                }
                disconnect() {}
            }
        );
        const { container, changeTask } = renderView();
        pointer(dot(container, 10), "down", 200);
        pointer(window, "move", 200 + 2 * DAY);
        act(() => turn());
        expect(screen.queryByTestId("line-map-move")).toBeNull();
        pointer(window, "up", 200 + 2 * DAY);
        await flush();
        expect(changeTask).not.toHaveBeenCalled();
        vi.unstubAllGlobals();
    });
});

describe("the keyboard", () => {
    it("moves a day with Shift and an arrow, then arrows, and Enter saves once", async () => {
        const { container, changeTask } = renderView();
        const el = stop(container, 10);
        fireEvent.keyDown(el, { key: "ArrowRight", shiftKey: true });
        fireEvent.keyDown(el, { key: "ArrowRight" });
        fireEvent.keyDown(el, { key: "ArrowRight" });
        fireEvent.keyDown(el, { key: "ArrowLeft" });
        expect(screen.getByTestId("line-map-move").textContent).toBe("Due Dec 11");
        expect(changeTask).not.toHaveBeenCalled();
        fireEvent.keyDown(el, { key: "Enter" });
        await flush();
        expect(changeTask).toHaveBeenCalledTimes(1);
        expect(changeTask).toHaveBeenLastCalledWith(10, { dueDate: "2026-12-11" });
        expect(screen.queryByTestId("line-map-panel")).toBeNull();
    });

    it("cancels on Escape and on leaving the stop", async () => {
        const { container, changeTask } = renderView();
        const el = stop(container, 10);
        fireEvent.keyDown(el, { key: "ArrowRight", shiftKey: true });
        fireEvent.keyDown(el, { key: "Escape" });
        expect(screen.queryByTestId("line-map-move")).toBeNull();
        fireEvent.keyDown(el, { key: "ArrowRight", shiftKey: true });
        fireEvent.blur(el);
        expect(screen.queryByTestId("line-map-move")).toBeNull();
        await flush();
        expect(changeTask).not.toHaveBeenCalled();
    });

    it("still walks the line with plain arrows", () => {
        const { container } = renderView();
        act(() => (stop(container, 10) as SVGGElement).focus());
        fireEvent.keyDown(stop(container, 10), { key: "ArrowRight" });
        expect(document.activeElement).toBe(stop(container, 11));
        expect(screen.queryByTestId("line-map-move")).toBeNull();
    });
});

describe("the upright (phone) list", () => {
    it("drags a row sideways after a long press: one update, a day every 24px", async () => {
        vi.useFakeTimers();
        vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(390);
        const { container, changeTask } = renderView();
        const rowEl = container.querySelector('[data-row="10"]') as Element;
        pointer(rowEl, "down", 100, "touch");
        act(() => void vi.advanceTimersByTime(500));
        pointer(window, "move", 148, "touch");
        expect(screen.getByTestId("line-map-move").textContent).toBe("Due Dec 11");
        expect(rowEl.textContent).toContain("Dec 11");
        expect(changeTask).not.toHaveBeenCalled();
        pointer(window, "up", 148, "touch");
        fireEvent.click(rowEl);
        await flush();
        expect(changeTask).toHaveBeenCalledTimes(1);
        expect(changeTask).toHaveBeenLastCalledWith(10, { dueDate: "2026-12-11" });
        expect(screen.queryByTestId("line-map-panel")).toBeNull();
    });
});
