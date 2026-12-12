/**
 * Linking two tasks on the Line map (MIP-3148): nothing is sent while the line is dragged, one
 * write per drop or ×, none on cancel, Undo takes it back, and a loop is refused. jsdom has no
 * layout, so the drawn coordinates are read from the SVG and the look is checked by screenshot.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastHost } from "../components/ui/feedback/Toast";
import { __resetToasts } from "../components/ui/feedback/toastStore";
import { ModalFrame } from "../components/ui/modal/ModalFrame";
import { markProjectArchived, resetArchiveStateForTests } from "../features/archive/archiveState";
import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule } from "../features/tasks/diagram/utils/computeSchedule";
import LineMapView from "../features/tasks/diagram/views/lineMap/LineMapView";
import { directLinkId, linkCheck } from "../features/tasks/diagram/views/lineMap/linkRules";
import { I18nProvider } from "../i18n";
import { buildJoyTheme } from "../theme/purplePalette";
import type { TaskTableProps } from "../types/tasks";

vi.mock("../features/tasks/components/card/parts", () => ({
    AssigneeAvatar: ({ name }: { name?: string | null }) => <span>{name}</span>,
}));
vi.mock("../features/tasks/components/TaskMentionHoverCard", () => ({
    TaskMentionHoverCard: ({ footer }: { footer?: React.ReactNode }) => (
        <div data-testid="task-card">{footer}</div>
    ),
}));

const TODAY = "2026-12-07"; // a Monday

const row = (id: number, due: string | null, extra: Partial<TaskTableProps> = {}) =>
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
        ...extra,
    }) as unknown as TaskTableProps;

const edge = (dependencyId: number, blockerTaskId: number, blockedTaskId: number) => ({
    dependencyId,
    blockerTaskId,
    blockedTaskId,
    otherStatus: { status: "Open" } as never,
});

/** 10 blocks 11; 12 stands alone. */
const graphOf = (): TaskGraph => ({
    rootTaskId: 1,
    tasks: [
        { ...row(1, "2026-12-30"), isMilestone: true } as TaskTableProps,
        row(10, "2026-12-09"),
        row(11, "2026-12-14"),
        row(12, "2026-12-11"),
    ],
    externalTasks: [],
    dependencyEdges: [edge(1, 10, 11)],
});

const dataOf = (graph: TaskGraph) =>
    ({
        graph,
        changeTask: vi.fn(),
        openPreview: vi.fn(),
        setError: vi.fn(),
        addLink: vi.fn().mockResolvedValue(77),
        removeLink: vi.fn().mockResolvedValue(true),
        refresh: vi.fn().mockResolvedValue(null),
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
    return {
        ...view,
        data,
        add: data.addLink as ReturnType<typeof vi.fn>,
        remove: data.removeLink as ReturnType<typeof vi.fn>,
    };
};

/** jsdom keeps no `pointerType` on its pointer events. */
const pointer = (
    el: EventTarget,
    type: "down" | "move" | "up" | "cancel" | "over" | "out",
    at: { x: number; y: number }
) => {
    const event = new MouseEvent(`pointer${type}`, {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX: at.x,
        clientY: at.y,
    });
    Object.defineProperty(event, "pointerType", { value: "mouse" });
    act(() => void el.dispatchEvent(event));
};

const stop = (c: HTMLElement, id: number) => c.querySelector(`g[data-stop="${id}"]`) as Element;
/** Where a task's dot is drawn (the SVG sits at 0,0 in jsdom). */
const at = (c: HTMLElement, id: number) => {
    const circle = c.querySelector(`[data-dot="${id}"] circle`)!;
    return { x: Number(circle.getAttribute("cx")), y: Number(circle.getAttribute("cy")) };
};
const handleOf = (c: HTMLElement, id: number) => {
    // Point at the stop again: a drop takes the handle away.
    pointer(stop(c, id), "out", { x: 0, y: 0 });
    pointer(stop(c, id), "over", { x: 0, y: 0 });
    return c.querySelector(`[data-link-handle="${id}"]`) as Element;
};
/** As a keyboard arrives: the browser then rings what it focuses, and the card shows. */
const keyboardFocus = (el: Element) => {
    // jsdom's own guess at `:focus-visible` is not a browser's.
    const matches = el.matches.bind(el);
    el.matches = ((s: string) => s === ":focus-visible" || matches(s)) as Element["matches"];
    act(() => (el as SVGGElement).focus());
};
const EMPTY = { x: 5, y: 5 };
const drag = (c: HTMLElement, from: number, to: { x: number; y: number }) => {
    const handle = handleOf(c, from);
    pointer(handle, "down", at(c, from));
    pointer(window, "move", { x: to.x + 6, y: to.y });
    pointer(window, "move", to);
};
const flush = () => act(async () => {});
const label = () => screen.getByTestId("line-map-link-label").textContent;

beforeEach(() => {
    __resetToasts();
    resetArchiveStateForTests();
});
afterEach(() => vi.restoreAllMocks());

describe("the link rules", () => {
    const graph = graphOf();
    const schedule = computeSchedule(graph, TODAY);

    it("refuses a loop, also one several steps long, and a link already there", () => {
        expect(linkCheck(schedule, graph, 11, 10)).toBe("loop");
        expect(linkCheck(schedule, graph, 10, 11)).toBe("already");
        expect(linkCheck(schedule, graph, 10, 10)).toBe("self");
        expect(linkCheck(schedule, graph, 12, 10)).toBe("ok");
        const longer = { ...graph, dependencyEdges: [edge(1, 10, 11), edge(2, 11, 12)] };
        expect(linkCheck(computeSchedule(longer, TODAY), longer, 12, 10)).toBe("loop");
    });

    it("sees a loop through a closed task between the two", () => {
        const through = {
            ...graph,
            tasks: [...graph.tasks, row(13, null, { status: "Closed" })],
            dependencyEdges: [edge(1, 10, 13), edge(2, 13, 12)],
        };
        expect(linkCheck(computeSchedule(through, TODAY), through, 12, 10)).toBe("loop");
    });

    it("finds only the link set on the two tasks themselves", () => {
        expect(directLinkId(graph, 10, 11)).toBe(1);
        expect(directLinkId(graph, 11, 10)).toBeNull();
    });
});

describe("dragging the handle", () => {
    it("sends nothing while dragging, one write on drop, and Undo removes it", async () => {
        const { container, add, remove } = renderView();
        drag(container, 11, EMPTY);
        expect(label()).toBe("Drop on the task blocked by Task 11");
        expect(container.querySelector('[data-link-handle="11"]')).toBeTruthy();
        pointer(window, "move", at(container, 12));
        expect(label()).toBe("Task 12 will be blocked by Task 11");
        expect(add).not.toHaveBeenCalled();

        pointer(window, "up", at(container, 12));
        await flush();
        expect(add).toHaveBeenCalledTimes(1);
        expect(add).toHaveBeenCalledWith(11, 12);
        expect(screen.getByText("Task 12 is now blocked by Task 11")).toBeTruthy();
        expect(screen.queryByTestId("line-map-link-preview")).toBeNull();
        expect(container.querySelector("[data-link-handle]")).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Undo" }));
        await flush();
        expect(remove).toHaveBeenCalledTimes(1);
        expect(remove).toHaveBeenCalledWith(77, 12);
    });

    it("hears the drop in the dialog the map opens in (MIP-3158)", async () => {
        // The dialog frame keeps a pointerup inside it from reaching the window.
        const data = dataOf(graphOf());
        render(
            <CssVarsProvider theme={buildJoyTheme("purple")}>
                <I18nProvider>
                    <ModalFrame size="canvas" title="Task graph" open onClose={() => {}}>
                        <LineMapView
                            data={data}
                            hideClosed={false}
                            schedule={computeSchedule(data.graph!, TODAY)}
                        />
                    </ModalFrame>
                </I18nProvider>
            </CssVarsProvider>
        );
        drag(document.body, 11, at(document.body, 12));
        pointer(stop(document.body, 12), "up", at(document.body, 12));
        await flush();
        expect(data.addLink).toHaveBeenCalledTimes(1);
        expect(data.addLink).toHaveBeenCalledWith(11, 12);
        expect(screen.queryByTestId("line-map-link-preview")).toBeNull();
    });

    it("does not change the date: the handle is not the dot", async () => {
        const { container, data } = renderView();
        drag(container, 10, at(container, 12));
        pointer(window, "up", at(container, 12));
        await flush();
        expect(data.changeTask).not.toHaveBeenCalled();
        expect(screen.queryByTestId("line-map-move")).toBeNull();
    });

    it("sends nothing on a drop on empty space, or on a press without a drag", async () => {
        const { container, add } = renderView();
        drag(container, 11, EMPTY);
        pointer(window, "up", EMPTY);
        const handle = handleOf(container, 11);
        pointer(handle, "down", at(container, 11));
        pointer(window, "up", at(container, 11));
        await flush();
        expect(add).not.toHaveBeenCalled();
    });

    it("cancels on Escape, keeping the dialog open", async () => {
        const { container, add } = renderView();
        const outer = vi.fn();
        window.addEventListener("keydown", outer);
        drag(container, 11, at(container, 12));
        fireEvent.keyDown(document.body, { key: "Escape" });
        window.removeEventListener("keydown", outer);
        expect(outer).not.toHaveBeenCalled();
        expect(screen.queryByTestId("line-map-link-preview")).toBeNull();
        pointer(window, "up", at(container, 12));
        await flush();
        expect(add).not.toHaveBeenCalled();
    });

    it("refuses a loop with the reason, and sends nothing", async () => {
        const { container, add } = renderView();
        drag(container, 11, at(container, 10));
        const why = "That would make a loop: Task 11 is already blocked by Task 10.";
        expect(label()).toBe(why);
        pointer(window, "up", at(container, 10));
        await flush();
        expect(add).not.toHaveBeenCalled();
        expect(screen.getByText(why)).toBeTruthy();
    });

    it("offers no handle in an archived project", () => {
        markProjectArchived({ projectId: 3 } as never, true);
        const { container } = renderView();
        expect(handleOf(container, 11)).toBeNull();
    });
});

describe("while the map changes", () => {
    it("drops on the task that is there now, after the map was laid out again", async () => {
        const data = dataOf(graphOf());
        const { container, add, rerender } = renderView(data);
        drag(container, 11, EMPTY);
        const next = { ...data, graph: { ...graphOf(), dependencyEdges: [] } };
        rerender(
            <CssVarsProvider theme={buildJoyTheme("purple")}>
                <I18nProvider>
                    <LineMapView
                        data={next}
                        hideClosed={false}
                        schedule={computeSchedule(next.graph, TODAY)}
                    />
                    <ToastHost />
                </I18nProvider>
            </CssVarsProvider>
        );
        const now = at(container, 12);
        pointer(window, "up", now);
        await flush();
        expect(add).toHaveBeenCalledWith(11, 12);
    });

    it("refuses a loop made by a save still on its way", async () => {
        let graph = { ...graphOf(), dependencyEdges: [] as ReturnType<typeof edge>[] };
        const data = dataOf(graph);
        data.getGraph = () => graph;
        let land: () => void = () => {};
        data.addLink = vi.fn(
            (first: number, waiting: number) =>
                new Promise<number>((resolve) => {
                    land = () => {
                        graph = {
                            ...graph,
                            dependencyEdges: [...graph.dependencyEdges, edge(7, first, waiting)],
                        };
                        resolve(7);
                    };
                })
        );
        const { container, add } = renderView(data);
        const link = (from: number, to: number) => {
            drag(container, from, at(container, to));
            pointer(window, "up", at(container, to));
        };
        link(10, 11);
        link(11, 12);
        link(12, 10);
        await flush();
        await act(async () => land());
        await act(async () => land());
        expect(add).toHaveBeenCalledTimes(2);
        expect(
            screen.getByText("That would make a loop: Task 12 is already blocked by Task 10.")
        ).toBeTruthy();
    });
});

describe("the × on an arrow", () => {
    const hover = (c: HTMLElement, key: string) =>
        pointer(c.querySelector(`[data-arrow="${key}"]`)!, "over", EMPTY);
    const NAME = "Remove the link: Task 11 is blocked by Task 10";

    it("removes the link with one write, and Undo adds it back", async () => {
        const data = dataOf(graphOf());
        data.getGraph = () => ({ ...graphOf(), dependencyEdges: [] });
        const { container, add, remove } = renderView(data);
        expect(screen.queryByRole("button", { name: NAME })).toBeNull();
        hover(container, "10-11");
        fireEvent.click(screen.getByRole("button", { name: NAME }));
        await flush();
        expect(remove).toHaveBeenCalledTimes(1);
        expect(remove).toHaveBeenCalledWith(1, 11);
        expect(screen.getByText("Task 11 is no longer blocked by Task 10")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Undo" }));
        await flush();
        expect(add).toHaveBeenCalledTimes(1);
        expect(add).toHaveBeenCalledWith(10, 11);
        // The × does not come back by itself.
        expect(screen.queryByTestId("line-map-arrow-action")).toBeNull();
    });

    it("says where to remove a link set on a parent task", () => {
        const graph = graphOf();
        graph.tasks.push(row(20, null));
        graph.tasks[2] = row(11, "2026-12-14", { parentTaskId: "20" });
        graph.dependencyEdges = [edge(1, 10, 20)];
        const { container } = renderView(dataOf(graph));
        hover(container, "10-11");
        expect(screen.getByTestId("line-map-arrow-action").textContent).toBe(
            "Set on a parent task. Remove it there."
        );
        expect(screen.queryByRole("button", { name: NAME })).toBeNull();
    });
});

describe("a closed task, shown on the map", () => {
    it("is history: no handle, not offered in the picker, no × on its link", () => {
        const graph = graphOf();
        graph.tasks[1] = row(10, "2026-12-03", { status: "Closed" });
        const { container } = renderView(dataOf(graph));
        expect(stop(container, 10)).toBeTruthy();
        expect(handleOf(container, 10)).toBeNull();
        pointer(container.querySelector('[data-arrow="10-11"]')!, "over", EMPTY);
        expect(screen.queryByTestId("line-map-arrow-action")).toBeNull();
        keyboardFocus(stop(container, 12));
        fireEvent.click(screen.getByRole("button", { name: "Add to Blocked by" }));
        expect(screen.queryByRole("button", { name: /T-10/ })).toBeNull();
        expect(screen.getByRole("button", { name: /T-11/ })).toBeTruthy();
    });
});

describe("without dragging", () => {
    it("adds what a task waits on from its card, refusing a loop there too", async () => {
        const { container, add } = renderView();
        keyboardFocus(stop(container, 10));
        fireEvent.click(screen.getByRole("button", { name: "Add to Blocked by" }));
        const looping = screen.getByRole("button", { name: /T-11/ });
        expect(looping.getAttribute("aria-disabled")).toBe("true");
        fireEvent.click(looping);
        expect(add).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole("button", { name: /T-12/ }));
        await flush();
        expect(add).toHaveBeenCalledTimes(1);
        expect(add).toHaveBeenCalledWith(12, 10);
    });

    it("opens the picker in its search box, ready to type (MIP-3167)", () => {
        const { container } = renderView();
        keyboardFocus(stop(container, 10));
        fireEvent.click(screen.getByRole("button", { name: "Add to Blocked by" }));
        expect(document.activeElement).toBe(screen.getByRole("textbox"));
    });

    it("leaves the search box alone on a touch screen, so no keyboard covers the list", () => {
        vi.stubGlobal("matchMedia", (query: string) => ({
            matches: query === "(pointer: coarse)",
            media: query,
            addEventListener: () => {},
            removeEventListener: () => {},
            addListener: () => {},
            removeListener: () => {},
        }));
        const { container } = renderView();
        keyboardFocus(stop(container, 10));
        fireEvent.click(screen.getByRole("button", { name: "Add to Blocked by" }));
        expect(document.activeElement).not.toBe(screen.getByRole("textbox"));
        vi.unstubAllGlobals();
    });

    it("opens the picker with + from a focused stop", () => {
        const { container } = renderView();
        fireEvent.keyDown(stop(container, 11), { key: "+" });
        expect(screen.getByRole("textbox", { name: "Search tasks" })).toBeTruthy();
    });
});
