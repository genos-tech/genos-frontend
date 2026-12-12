/**
 * MIP-3164: the Graph canvas stays mounted under the other views, so going back to it does not
 * build every card again. Hidden, it draws nothing; shown again, it redraws only if something it
 * shows changed meanwhile.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ModalTaskDiagram } from "../features/tasks/diagram/components/ModalTaskDiagram";
import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { canvasReturnPlan, type CanvasStamp } from "../features/tasks/diagram/utils/canvasStamp";
import { keepUnchanged } from "../features/tasks/diagram/utils/keepUnchanged";
import { TASK_DIAGRAM_VIEW_KEY } from "../hooks/common/useTaskDiagramViewPreference";
import type { TaskTableProps } from "../types/tasks";

const loadTaskGraph = vi.fn();
const layouts = vi.fn();
vi.mock("../features/tasks/diagram/services/loadTaskGraph", () => ({
    loadTaskGraph: (...args: unknown[]) => loadTaskGraph(...args),
}));
vi.mock("../features/tasks/diagram/utils/layoutDiagramGraph", async (importOriginal) => {
    const actual =
        await importOriginal<
            typeof import("../features/tasks/diagram/utils/layoutDiagramGraph")
        >();
    return {
        ...actual,
        layoutDiagramGraph: (...args: Parameters<typeof actual.layoutDiagramGraph>) => {
            layouts();
            return actual.layoutDiagramGraph(...args);
        },
    };
});
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../features/tasks/diagram/components/TaskNodeCard", () => ({
    TaskNodeCard: ({ data }: { data: { task: { id: string; title: string } } }) => (
        <div data-testid={`card-${data.task.id}`}>{data.task.title}</div>
    ),
}));
vi.mock("../features/tasks/diagram/components/MilestoneNodeCard", () => ({
    MilestoneNodeCard: () => null,
}));
// One stand-in view, which can ask for the graph again as a link made in the Line map does.
vi.mock("../features/tasks/diagram/views/scheduleViews", () => {
    const Component = ({ data }: { data: TaskGraphData }) => (
        <button type="button" onClick={() => void data.refresh({ fit: false })}>
            refresh graph
        </button>
    );
    return { SCHEDULE_VIEWS: [{ id: "runway", Component }], PROJECT_SCHEDULE_VIEWS: [] };
});
vi.stubGlobal(
    "ResizeObserver",
    class {
        observe() {}
        unobserve() {}
        disconnect() {}
    }
);

const row = (id: number, extra: Record<string, unknown> = {}) =>
    ({
        id: String(id),
        title: `task ${id}`,
        status: "Open",
        parentTaskId: id === 1 ? null : "1",
        projectId: 1,
        tags: [],
        ...extra,
    }) as unknown as TaskTableProps;

const graph = (title = "task 2"): TaskGraph => ({
    rootTaskId: 1,
    tasks: [row(1), row(2, { title }), row(3, { status: "Closed" })],
    externalTasks: [],
    dependencyEdges: [],
});

const renderModal = () =>
    render(
        <CssVarsProvider>
            <ModalTaskDiagram
                myself={{ userId: "u1", teamId: "t1" } as never}
                open={true}
                projectId={1}
                rootLabel="KDS-1 · One"
                rootTaskId={1}
                usePM={{} as never}
                useTM={{ currentPreviewTaskId: -1 } as never}
                onClose={vi.fn()}
            />
        </CssVarsProvider>
    );

// The pinned tab's name ends with what the pin means.
const tab = (name: string) => screen.getByRole("tab", { name: new RegExp(`^${name}`) });
const layer = () => screen.getByTestId("task-graph-canvas");
const isHidden = () => layer().hasAttribute("data-hidden");

beforeEach(() => {
    window.localStorage.clear();
    layouts.mockClear();
    loadTaskGraph.mockReset();
    loadTaskGraph.mockImplementation(async () => graph());
    vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("going back to the Graph view", { timeout: 20000 }, () => {
    it("keeps the same cards, hidden under the other view, and lays nothing out again", async () => {
        renderModal();
        const card = await screen.findByTestId("card-2");
        const drawn = layouts.mock.calls.length;

        fireEvent.click(tab("Runway"));
        await screen.findByText("refresh graph");
        expect(isHidden()).toBe(true);
        expect(within(layer()).getByTestId("card-2")).toBe(card);

        fireEvent.click(tab("Graph"));
        expect(isHidden()).toBe(false);
        expect(screen.getByTestId("card-2")).toBe(card);
        expect(layouts.mock.calls.length).toBe(drawn);
    });

    it("redraws nothing when a reload hands over the same sprints", async () => {
        const sprints = () => ({ projectSprints: { 1: [{ sprintId: 4, name: "S4" }] } });
        const ui = (useSM: unknown) => (
            <CssVarsProvider>
                <ModalTaskDiagram
                    myself={{ userId: "u1", teamId: "t1" } as never}
                    open={true}
                    projectId={1}
                    rootLabel="KDS-1 · One"
                    rootTaskId={1}
                    usePM={{} as never}
                    useSM={useSM as never}
                    useTM={{ currentPreviewTaskId: -1 } as never}
                    onClose={vi.fn()}
                />
            </CssVarsProvider>
        );
        const { rerender } = render(ui(sprints()));
        await screen.findByTestId("card-2");
        fireEvent.click(tab("Runway"));
        const drawn = layouts.mock.calls.length;

        rerender(ui(sprints()));
        fireEvent.click(tab("Graph"));
        expect(layouts.mock.calls.length).toBe(drawn);
    });

    it("draws a change made meanwhile, once, when it is shown again", async () => {
        renderModal();
        await screen.findByTestId("card-2");
        fireEvent.click(tab("Runway"));
        const drawn = layouts.mock.calls.length;

        loadTaskGraph.mockImplementation(async () => graph("renamed elsewhere"));
        await act(async () => {
            fireEvent.click(await screen.findByText("refresh graph"));
        });
        expect(layouts.mock.calls.length).toBe(drawn);
        expect(within(layer()).getByTestId("card-2").textContent).toBe("task 2");

        fireEvent.click(tab("Graph"));
        await waitFor(() =>
            expect(screen.getByTestId("card-2").textContent).toBe("renamed elsewhere")
        );
        expect(layouts.mock.calls.length).toBe(drawn + 1);
    });

    it("sorts the cards again for a status changed meanwhile, active work first", async () => {
        const siblings = (status: string): TaskGraph => ({
            ...graph(),
            tasks: [row(1), row(2), row(4, { status })],
        });
        const left = (id: number) => {
            const card = document.querySelector<HTMLElement>(`.react-flow__node[data-id="${id}"]`);
            return Number(/translate\((-?[\d.]+)px/.exec(card!.style.transform)![1]);
        };
        loadTaskGraph.mockImplementation(async () => siblings("Open"));
        renderModal();
        await screen.findByTestId("card-4");
        expect(left(2)).toBeLessThan(left(4));
        fireEvent.click(tab("Runway"));

        loadTaskGraph.mockImplementation(async () => siblings("WIP"));
        await act(async () => {
            fireEvent.click(await screen.findByText("refresh graph"));
        });
        fireEvent.click(tab("Graph"));
        await waitFor(() => expect(left(4)).toBeLessThan(left(2)));
    });

    it("follows the hide-closed choice made in another view", async () => {
        renderModal();
        await screen.findByTestId("card-2");
        // Closed tasks are hidden until asked for.
        expect(screen.queryByTestId("card-3")).toBeNull();
        fireEvent.click(tab("Runway"));
        const drawn = layouts.mock.calls.length;

        fireEvent.click(
            screen.getAllByRole("button", { name: "Show closed and rejected tasks" })[0]
        );
        expect(layouts.mock.calls.length).toBe(drawn);

        fireEvent.click(tab("Graph"));
        expect(await screen.findByTestId("card-3")).toBeTruthy();
        expect(layouts.mock.calls.length).toBe(drawn + 1);
    });

    it("builds no canvas when the dialog opens on another view", async () => {
        window.localStorage.setItem(TASK_DIAGRAM_VIEW_KEY, "runway");
        renderModal();
        await screen.findByText("refresh graph");
        expect(screen.queryByTestId("task-graph-canvas")).toBeNull();

        fireEvent.click(tab("Graph"));
        expect(await screen.findByTestId("card-2")).toBeTruthy();
    });
});

describe("canvasReturnPlan", () => {
    const stamp: CanvasStamp = {
        graph: graph(),
        request: 1,
        hideClosed: true,
        previewTaskId: -1,
        highlightAssigneeId: undefined,
        sprints: undefined,
        projectName: "P",
        words: {},
    };
    const plan = (now: Partial<CanvasStamp>, fit = false) =>
        canvasReturnPlan(stamp, { ...stamp, ...now }, fit);

    it("keeps a canvas nothing changed for, whatever the last request asked", () => {
        expect(plan({})).toBe("keep");
        expect(plan({}, true)).toBe("keep");
    });

    it("redraws for each thing the cards show", () => {
        for (const change of [
            { graph: graph() },
            { request: 2 },
            { previewTaskId: 2 },
            { highlightAssigneeId: "u1" },
            { sprints: [] },
            { projectName: "Q" },
            { words: {} },
        ]) {
            expect(plan(change)).toBe("redraw");
        }
    });

    it("frames the graph again when the shown cards change, or a load asked for it", () => {
        expect(plan({ hideClosed: false })).toBe("fit");
        expect(plan({ request: 2 }, true)).toBe("fit");
        expect(canvasReturnPlan(null, stamp, false)).toBe("fit");
    });

    it("waits for a graph", () => {
        expect(canvasReturnPlan(null, { ...stamp, graph: null }, true)).toBe("keep");
    });
});

describe("keepUnchanged", () => {
    const node = (id: string, title: string, x = 0) => ({
        id,
        position: { x, y: 0 },
        data: { title, onDelete: () => {} },
    });

    it("hands back the old object for what would look the same", () => {
        // React Flow adds measurements to the nodes it holds: they are not compared.
        const old = [{ ...node("1", "a"), measured: { width: 1 } }, node("2", "b")];
        const [same, renamed, added] = keepUnchanged(old, [
            node("1", "a"),
            node("2", "c"),
            node("3", "d"),
        ]);
        expect(same).toBe(old[0]);
        expect(renamed).not.toBe(old[1]);
        expect(renamed.data.title).toBe("c");
        expect(added.id).toBe("3");
    });

    it("takes the new one for a card that moved, and drops the ones that left", () => {
        const old = [node("1", "a"), node("2", "b")];
        const out = keepUnchanged(old, [node("1", "a", 40)]);
        expect(out).toHaveLength(1);
        expect(out[0].position.x).toBe(40);
    });
});
