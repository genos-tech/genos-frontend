/**
 * MIP-3181: what a large task graph does not do again. Showing or hiding closed tasks hands a
 * card that only moved its old data and measured size, so it is neither rendered nor measured
 * again; and the dialog draws as soon as its code is here, without a `Suspense` fallback.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen, waitFor } from "@testing-library/react";
import type { Node } from "@xyflow/react";
import { describe, expect, it, vi } from "vitest";

import {
    TaskFlowCanvas,
    TaskFlowCanvasView,
} from "../features/tasks/diagram/components/TaskFlowCanvas";
import { keepUnchanged, sameCardData } from "../features/tasks/diagram/utils/keepUnchanged";
import type { TaskTableProps } from "../types/tasks";
import { screenWhenLoaded } from "../utils/preloadableLazy";

const loadTaskGraph = vi.fn();
vi.mock("../features/tasks/diagram/services/loadTaskGraph", () => ({
    loadTaskGraph: (...args: unknown[]) => loadTaskGraph(...args),
}));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../features/tasks/diagram/components/TaskNodeCard", () => ({
    TaskNodeCard: () => <div>card</div>,
}));
vi.mock("../features/tasks/diagram/components/MilestoneNodeCard", () => ({
    MilestoneNodeCard: () => <div>milestone</div>,
}));

let flowNodes: Node[] = [];
// jsdom measures no card; the framing test says the cards are measured.
let measured = false;
const fitView = vi.fn();
vi.mock("@xyflow/react", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@xyflow/react")>();
    return {
        ...actual,
        useNodesInitialized: () => measured,
        useReactFlow: () => ({ ...actual.useReactFlow(), fitView }),
        ReactFlow: (props: { nodes: Node[] }) => {
            flowNodes = props.nodes;
            return <actual.ReactFlow {...props} />;
        },
    };
});

vi.stubGlobal(
    "ResizeObserver",
    class {
        observe() {}
        unobserve() {}
        disconnect() {}
    }
);

describe("a redraw of the graph", () => {
    const card = (x: number, title: string) => ({
        id: "1",
        position: { x, y: 0 },
        data: { title },
    });

    it("gives a card that only moved its old data and measured size", () => {
        const old = { ...card(0, "a"), measured: { width: 100, height: 50 } };
        const [moved] = keepUnchanged<Node>([old], [card(200, "a")]);
        expect(moved.position.x).toBe(200);
        expect(moved.data).toBe(old.data);
        expect(moved.measured).toBe(old.measured);
        expect(sameCardData(old, moved)).toBe(true);
    });

    it("renders a card again when what it shows changed", () => {
        const old = { ...card(0, "a"), measured: { width: 100, height: 50 } };
        const [changed] = keepUnchanged<Node>([old], [card(200, "b")]);
        expect(changed.data).toEqual({ title: "b" });
        expect(changed.measured).toBeUndefined();
        expect(sameCardData(old, changed)).toBe(false);
    });

    it("keeps the data of the cards that stay when closed tasks are hidden", async () => {
        const row = (id: number, status: string): TaskTableProps =>
            ({
                id: String(id),
                title: `task ${id}`,
                status,
                parentTaskId: id === 1 ? null : "1",
                projectId: 1,
                tags: [],
            }) as unknown as TaskTableProps;
        loadTaskGraph.mockImplementation(async () => ({
            rootTaskId: 1,
            tasks: [row(1, "Open"), row(2, "Closed"), row(3, "Open")],
            externalTasks: [],
            dependencyEdges: [],
        }));
        const canvas = (hideClosed: boolean) => (
            <CssVarsProvider>
                <TaskFlowCanvas
                    hideClosed={hideClosed}
                    myself={{ userId: "u1", teamId: "t1" } as never}
                    projectId={1}
                    rootTaskId={1}
                    usePM={{} as never}
                    useTM={{ currentPreviewTaskId: -1, setAllTasks: vi.fn() } as never}
                    onCloseModal={vi.fn()}
                />
            </CssVarsProvider>
        );
        const view = render(canvas(false));
        await waitFor(() => expect(flowNodes).toHaveLength(3));
        const before = new Map(flowNodes.map((n) => [n.id, n.data]));

        view.rerender(canvas(true));

        await waitFor(() => expect(flowNodes).toHaveLength(2));
        for (const node of flowNodes) expect(node.data).toBe(before.get(node.id));
    });
});

describe("a canvas that mounts after the data moved on", () => {
    it("frames its first drawing even when the latest request asks for no fit", async () => {
        measured = true;
        fitView.mockClear();
        const graph = {
            rootTaskId: 1,
            tasks: [{ id: "1", title: "a", status: "Open", projectId: 1, tags: [] }],
            externalTasks: [],
            dependencyEdges: [],
        };
        const data = {
            loading: false,
            error: null,
            setError: vi.fn(),
            getGraph: () => graph,
            // As after an edit made on a schedule view, before Graph was ever shown.
            layoutRequest: { id: 2, fit: false },
            newTaskIdsRef: { current: new Set<number>() },
        };
        render(
            <CssVarsProvider>
                <TaskFlowCanvasView
                    data={data as never}
                    hideClosed={false}
                    projectId={1}
                    usePM={{} as never}
                    useTM={{ currentPreviewTaskId: -1 } as never}
                />
            </CssVarsProvider>
        );
        await waitFor(() => expect(fitView).toHaveBeenCalled());
        measured = false;
    });
});

describe("screenWhenLoaded", () => {
    const Hello = ({ name }: { name: string }) => <span>hello {name}</span>;
    const Failed = () => <span>failed</span>;

    it("draws nothing until the code is here, then the screen, at once from then on", async () => {
        const Screen = screenWhenLoaded<{ name: string }>(() => Promise.resolve(Hello), Failed);
        const first = render(<Screen name="a" />);
        expect(first.container).toBeEmptyDOMElement();
        expect(await screen.findByText("hello a")).toBeInTheDocument();
        first.unmount();

        render(<Screen name="b" />);
        expect(screen.getByText("hello b")).toBeInTheDocument();
    });

    it("draws the failure when the code cannot be fetched", async () => {
        const Screen = screenWhenLoaded<{ name: string }>(
            () => Promise.reject(new TypeError("Failed to fetch dynamically imported module")),
            Failed
        );
        render(<Screen name="a" />);
        expect(await screen.findByText("failed")).toBeInTheDocument();
    });
});
