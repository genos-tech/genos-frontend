/**
 * MIP-3190: Delete on a picked line of the task graph offers Undo. The line leaves at once, the
 * write goes when the toast has gone, Undo sends nothing. Lines of read-only cards stay.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "../components/ui/feedback/toastStore";
import { TaskFlowCanvas } from "../features/tasks/diagram/components/TaskFlowCanvas";
import { __resetUndoables, flushUndoables } from "../hooks/common/useUndoableAction";
import type { TaskTableProps } from "../types/tasks";

const loadTaskGraph = vi.fn();
const patchTaskFields = vi.fn();
const removeTaskDependency = vi.fn();
const createTaskDependency = vi.fn();
vi.mock("../features/tasks/diagram/services/loadTaskGraph", () => ({
    loadTaskGraph: (...args: unknown[]) => loadTaskGraph(...args),
}));
vi.mock("../features/tasks/diagram/services/patchTaskFields", () => ({
    patchTaskFields: (...args: unknown[]) => patchTaskFields(...args),
}));
vi.mock("../features/tasks/services/createTaskDependency", () => ({
    createTaskDependency: (...args: unknown[]) => createTaskDependency(...args),
}));
vi.mock("../features/tasks/services/addTask", () => ({ addTask: vi.fn() }));
vi.mock("../db/services/task-full.service", () => ({ invalidateCachedFullTask: vi.fn() }));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../features/tasks/diagram/components/TaskNodeCard", () => ({
    TaskNodeCard: ({ data }: { data: { task: { id: string } } }) => (
        <div data-testid={`card-${data.task.id}`}>card</div>
    ),
}));
vi.mock("../features/tasks/diagram/components/MilestoneNodeCard", () => ({
    MilestoneNodeCard: () => null,
}));

// jsdom measures no handles, so React Flow draws no lines here: read them from its props.
type Line = { id: string; deletable?: boolean; reconnectable?: boolean };
let flowProps: {
    edges: Line[];
    onEdgesChange: (changes: { type: "select"; id: string; selected: boolean }[]) => void;
    onConnect: (c: object) => void;
};
vi.mock("@xyflow/react", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@xyflow/react")>();
    return {
        ...actual,
        ReactFlow: (props: Record<string, unknown>) => {
            flowProps = props as unknown as typeof flowProps;
            return <actual.ReactFlow {...(props as object)} />;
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

const row = (id: number, parentTaskId: number | null, assigneeId = "u1"): TaskTableProps =>
    ({
        id: String(id),
        title: `task ${id}`,
        status: "Open",
        parentTaskId: parentTaskId == null ? null : String(parentTaskId),
        projectId: 1,
        assigneeId,
        tags: [],
    }) as unknown as TaskTableProps;

// 1 is the parent of 2, 3 and 4 (4 is another member's); 2 blocks 3 and 4.
const graph = () => ({
    rootTaskId: 1,
    tasks: [row(1, null), row(2, 1), row(3, 1), row(4, 1, "u2")],
    externalTasks: [],
    dependencyEdges: [
        { dependencyId: 77, blockerTaskId: 2, blockedTaskId: 3, otherStatus: "Open" as const },
        { dependencyId: 88, blockerTaskId: 2, blockedTaskId: 4, otherStatus: "Open" as const },
    ],
});

const ids = () => flowProps.edges.map((e) => e.id);

const open = async (highlight?: string) => {
    const view = render(
        <CssVarsProvider>
            <div style={{ width: 800, height: 600 }}>
                <TaskFlowCanvas
                    hideClosed={false}
                    highlightAssigneeId={highlight}
                    myself={{ userId: "u1", teamId: "t1" } as never}
                    projectId={1}
                    rootTaskId={1}
                    usePM={{} as never}
                    useTM={
                        {
                            currentPreviewTaskId: -1,
                            setAllTasks: vi.fn(),
                            loadUpdatedTask: vi.fn().mockResolvedValue(undefined),
                            removeTaskDependency,
                            refreshTaskStatuses: vi.fn().mockResolvedValue(undefined),
                        } as never
                    }
                    onCloseModal={vi.fn()}
                />
            </div>
        </CssVarsProvider>
    );
    await screen.findByTestId("card-2");
    await waitFor(() => expect(ids()).toContain("d-77"));
    return view;
};

const remove = async (...edgeIds: string[]) => {
    act(() =>
        flowProps.onEdgesChange(edgeIds.map((id) => ({ type: "select", id, selected: true })))
    );
    await act(async () => {
        const canvas = document.querySelector(".react-flow")!.parentElement!;
        fireEvent.keyDown(canvas, { key: "Delete", code: "Delete" });
        await new Promise((r) => setTimeout(r, 100));
    });
};

describe("removing a line of the task graph", { timeout: 20000 }, () => {
    const undoable = vi.spyOn(toast, "undoable");
    const clickUndo = async () => {
        const undo = undoable.mock.calls.at(-1)![1];
        await act(async () => undo());
    };

    beforeEach(() => {
        __resetUndoables();
        undoable.mockClear();
        loadTaskGraph.mockReset().mockImplementation(async () => graph());
        patchTaskFields.mockReset().mockResolvedValue({ ok: true });
        removeTaskDependency.mockReset().mockResolvedValue(true);
        createTaskDependency.mockReset().mockResolvedValue({ ok: true });
        vi.spyOn(console, "error").mockImplementation(() => {});
    });

    it.each([
        ["d-77", "task 3 is no longer blocked by task 2"],
        ["s-1-3", "task 3 is no longer under task 1"],
    ])("hides %s behind a toast, and Undo sends nothing", async (edgeId, words) => {
        await open();
        await remove(edgeId);
        expect(ids()).not.toContain(edgeId);
        expect(String(undoable.mock.calls.at(-1)![0]).replace(/\p{Cf}/gu, "")).toBe(words);
        await clickUndo();
        expect(ids()).toContain(edgeId);
        await act(async () => flushUndoables("next"));
        expect(removeTaskDependency).not.toHaveBeenCalled();
        expect(patchTaskFields).not.toHaveBeenCalled();
    });

    it("counts several lines in one toast, and writes each when it ends", async () => {
        await open();
        await remove("d-77", "s-1-3");
        expect(undoable).toHaveBeenCalledTimes(1);
        expect(undoable.mock.calls[0][0]).toBe("2 links removed");
        await act(async () => flushUndoables("next"));
        expect(removeTaskDependency).toHaveBeenCalledWith(77, 3);
        await waitFor(() => expect(patchTaskFields).toHaveBeenCalledTimes(1));
    });

    it("still writes when the graph is closed while the toast is up", async () => {
        const view = await open();
        await remove("s-1-3");
        view.unmount();
        expect(patchTaskFields).not.toHaveBeenCalled();
        await act(async () => flushUndoables("next"));
        await waitFor(() => expect(patchTaskFields).toHaveBeenCalled());
        expect(patchTaskFields).toHaveBeenCalledWith(
            3,
            { parent_task_id: null, milestone: null },
            "tok",
            { suppressErrorToast: true }
        );
    });

    it("leaves a parent set while the toast was up", async () => {
        await open();
        await remove("s-1-3");
        // Moved under task 2 from somewhere else before the toast ended.
        loadTaskGraph.mockImplementation(async () => ({
            ...graph(),
            tasks: [row(1, null), row(2, 1), row(3, 2), row(4, 1, "u2")],
        }));
        await act(async () => {
            flushUndoables("next");
            await new Promise((r) => setTimeout(r, 50));
        });
        expect(patchTaskFields).not.toHaveBeenCalled();
    });

    it("keeps a milestone set while the toast was up", async () => {
        await open();
        await remove("s-1-3");
        loadTaskGraph.mockImplementation(async () => {
            const g = graph();
            return {
                ...g,
                tasks: g.tasks.map((t) => (t.id === "3" ? { ...t, milestoneId: 5 } : t)),
            };
        });
        await act(async () => flushUndoables("next"));
        await waitFor(() =>
            expect(patchTaskFields).toHaveBeenCalledWith(
                3,
                { parent_task_id: null },
                "tok",
                expect.anything()
            )
        );
    });

    it("puts a refused line back and says why", async () => {
        patchTaskFields.mockResolvedValue({ ok: false, error: "Not allowed here." });
        await open();
        await remove("s-1-3");
        await act(async () => flushUndoables("next"));
        await waitFor(() => expect(ids()).toContain("s-1-3"));
        expect(screen.getByText("Not allowed here.")).toBeTruthy();
    });

    it("sends a waiting removal before a new line is saved", async () => {
        await open();
        await remove("d-77");
        await act(async () => {
            flowProps.onConnect({
                source: "2",
                target: "3",
                sourceHandle: "dependency-right",
                targetHandle: "dependency-left",
            });
            await new Promise((r) => setTimeout(r, 50));
        });
        expect(removeTaskDependency).toHaveBeenCalledWith(77, 3);
    });

    it("locks a line to another project, not one to an outside card of this project", async () => {
        // 9 is in another project, 8 is outside the tree but in this one; both block 2.
        loadTaskGraph.mockImplementation(async () => ({
            ...graph(),
            externalTasks: [
                { ...row(8, null), projectId: 1 },
                { ...row(9, null), projectId: 2 },
            ],
            dependencyEdges: [
                ...graph().dependencyEdges,
                { dependencyId: 8, blockerTaskId: 8, blockedTaskId: 2, otherStatus: "Open" },
                { dependencyId: 9, blockerTaskId: 9, blockedTaskId: 2, otherStatus: "Open" },
            ],
        }));
        await open();
        const line = (id: string) => flowProps.edges.find((e) => e.id === id)!;
        expect(line("d-9").deletable).toBe(false);
        expect(line("d-8").deletable).toBe(true);
    });

    it("leaves the lines of another member's card alone", async () => {
        await open("u1");
        const line = flowProps.edges.find((e) => e.id === "d-88")!;
        expect(line.deletable).toBe(false);
        expect(line.reconnectable).toBe(false);
        await remove("d-88");
        expect(ids()).toContain("d-88");
        expect(undoable).not.toHaveBeenCalled();
    });
});
