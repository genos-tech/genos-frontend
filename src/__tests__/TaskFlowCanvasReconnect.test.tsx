/**
 * Moving a "waits on" line in the graph (MIP-3161): the old link is removed only once
 * the new one is saved, so a move the server refuses changes nothing.
 *
 * React Flow is replaced by a stub that hands back the `onReconnect` the canvas gives
 * it: a real drag needs layout, which jsdom does not have.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, render, screen, waitFor } from "@testing-library/react";
import type * as XYFlow from "@xyflow/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TaskFlowCanvas } from "../features/tasks/diagram/components/TaskFlowCanvas";
import { HANDLE } from "../features/tasks/diagram/types";

const flow: { onReconnect?: XYFlow.OnReconnect; onConnect?: XYFlow.OnConnect } = {};
vi.mock("@xyflow/react", async (importActual) => ({
    ...(await importActual<typeof XYFlow>()),
    ReactFlow: (props: {
        edges: XYFlow.Edge[];
        onConnect?: XYFlow.OnConnect;
        onReconnect?: XYFlow.OnReconnect;
    }) => {
        flow.onReconnect = props.onReconnect;
        flow.onConnect = props.onConnect;
        return <div data-testid="lines">{props.edges.length}</div>;
    },
}));

const loadTaskGraph = vi.fn();
vi.mock("../features/tasks/diagram/services/loadTaskGraph", () => ({
    loadTaskGraph: (...args: unknown[]) => loadTaskGraph(...args),
}));
const createTaskDependency = vi.fn();
vi.mock("../features/tasks/services/createTaskDependency", () => ({
    createTaskDependency: (...args: unknown[]) => createTaskDependency(...args),
}));
const deleteTaskDependency = vi.fn();
vi.mock("../features/tasks/services/deleteTaskDependency", () => ({
    deleteTaskDependency: (...args: unknown[]) => deleteTaskDependency(...args),
}));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));

// jsdom has no ResizeObserver, which React Flow reads on mount.
vi.stubGlobal(
    "ResizeObserver",
    class {
        observe() {}
        unobserve() {}
        disconnect() {}
    }
);

/** Task 1 blocks task 2, saved as dependency 7. */
const OLD_EDGE = {
    id: "d-7",
    source: "1",
    target: "2",
    data: { kind: "dependency", dependencyId: 7, blockerTaskId: 1, blockedTaskId: 2 },
};

const LOOP = "That would make a loop.";

const loadUpdatedTask = vi.fn();

const renderCanvas = async () => {
    render(
        <CssVarsProvider>
            <TaskFlowCanvas
                hideClosed={false}
                myself={{ userId: "u1", teamId: "t1" } as never}
                projectId={9}
                rootTaskId={5}
                usePM={{} as never}
                useTM={{ currentPreviewTaskId: -1, loadUpdatedTask } as never}
                onCloseModal={vi.fn()}
            />
        </CssVarsProvider>
    );
    await waitFor(() => expect(loadTaskGraph).toHaveBeenCalledTimes(1));
    expect(flow.onReconnect).toBeDefined();
};

const move = (source: number, target: number) =>
    act(async () => {
        await flow.onReconnect?.(OLD_EDGE, {
            source: String(source),
            target: String(target),
            sourceHandle: null,
            targetHandle: null,
        });
    });

/** The writes, in the order they were sent. */
const writes = () =>
    [
        ...createTaskDependency.mock.calls.map((c, i) => ({
            at: createTaskDependency.mock.invocationCallOrder[i],
            write: `create ${c[0]}>${c[1]}`,
        })),
        ...deleteTaskDependency.mock.calls.map((c, i) => ({
            at: deleteTaskDependency.mock.invocationCallOrder[i],
            write: `delete ${c[0]}`,
        })),
    ]
        .sort((a, b) => a.at - b.at)
        .map((w) => w.write);

describe("TaskFlowCanvas: moving a dependency line", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        flow.onReconnect = undefined;
        loadTaskGraph.mockResolvedValue({
            tasks: [],
            structureEdges: [],
            dependencyEdges: [],
            externalTasks: [],
        });
        createTaskDependency.mockResolvedValue({ ok: true, ref: {} });
        deleteTaskDependency.mockResolvedValue({ ok: true });
        vi.spyOn(console, "error").mockImplementation(() => {});
    });

    it("saves the new link, then removes the old one", async () => {
        await renderCanvas();

        await move(1, 3);

        expect(writes()).toEqual(["create 1>3", "delete 7"]);
        expect(loadTaskGraph).toHaveBeenCalledTimes(2);
        expect(loadUpdatedTask).toHaveBeenCalledWith(9);
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("keeps the old link when the new one is refused, and says why", async () => {
        createTaskDependency.mockResolvedValue({ ok: false, error: LOOP });
        await renderCanvas();

        await move(1, 3);

        expect(writes()).toEqual(["create 1>3"]);
        // Drawn again from the server, and the reason survives that reload.
        expect(loadTaskGraph).toHaveBeenCalledTimes(2);
        expect(screen.getByRole("alert").textContent).toContain(LOOP);
    });

    it("says why when the old link cannot be removed", async () => {
        deleteTaskDependency.mockResolvedValue({ ok: false, error: "Not removed." });
        await renderCanvas();

        await move(1, 3);

        expect(loadTaskGraph).toHaveBeenCalledTimes(2);
        expect(screen.getByRole("alert").textContent).toContain("Not removed.");
    });

    it("sends nothing when the line is dropped back where it was", async () => {
        await renderCanvas();

        await move(1, 2);

        expect(writes()).toEqual([]);
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("removes first when the link is turned round", async () => {
        await renderCanvas();

        await move(2, 1);

        expect(writes()).toEqual(["delete 7", "create 2>1"]);
    });

    it("puts the old link back when the turned-round one is refused", async () => {
        createTaskDependency.mockResolvedValueOnce({ ok: false, error: LOOP });
        await renderCanvas();

        await move(2, 1);

        expect(writes()).toEqual(["delete 7", "create 2>1", "create 1>2"]);
        expect(screen.getByRole("alert").textContent).toContain(LOOP);
    });

    it("says why when the old link cannot be put back", async () => {
        createTaskDependency
            .mockResolvedValueOnce({ ok: false, error: LOOP })
            .mockResolvedValueOnce({ ok: false, error: "Not restored." });
        await renderCanvas();

        await move(2, 1);

        expect(loadTaskGraph).toHaveBeenCalledTimes(2);
        expect(screen.getByRole("alert").textContent).toContain("Not restored.");
    });

    it("creates nothing when the link to turn round cannot be removed", async () => {
        deleteTaskDependency.mockResolvedValue({ ok: false, error: "Not removed." });
        await renderCanvas();

        await move(2, 1);

        expect(writes()).toEqual(["delete 7"]);
        expect(screen.getByRole("alert").textContent).toContain("Not removed.");
    });
});

/** A line drawn from one card's right dot to another's left dot. */
const draw = (source: number, target: number) =>
    act(async () => {
        flow.onConnect?.({
            source: String(source),
            target: String(target),
            sourceHandle: HANDLE.dependencyRight,
            targetHandle: HANDLE.dependencyLeft,
        });
    });

describe("TaskFlowCanvas: drawing a dependency line", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        loadTaskGraph.mockResolvedValue({
            tasks: [],
            structureEdges: [],
            dependencyEdges: [],
            externalTasks: [],
        });
        createTaskDependency.mockResolvedValue({ ok: true, ref: {} });
    });

    it("takes a refused line off the canvas and says why, once", async () => {
        createTaskDependency.mockResolvedValue({ ok: false, error: LOOP });
        await renderCanvas();

        await draw(1, 3);

        // The canvas words the reason itself, so the generic toast is turned off.
        expect(createTaskDependency).toHaveBeenCalledWith(1, 3, "tok", {
            suppressErrorToast: true,
        });
        expect(screen.getByTestId("lines").textContent).toBe("0");
        expect(screen.getByRole("alert").textContent).toContain(LOOP);
    });

    it("draws nothing for a line from a card back to itself", async () => {
        await renderCanvas();

        await draw(1, 1);

        expect(createTaskDependency).not.toHaveBeenCalled();
        expect(screen.getByTestId("lines").textContent).toBe("0");
    });
});
