/**
 * MIP-3165: the lines of the task graph are not Tab stops, so the keyboard reaches the cards
 * first. L on a focused card picks its lines one by one, Delete removes the picked one.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TaskFlowCanvas } from "../features/tasks/diagram/components/TaskFlowCanvas";
import { isCardLinkKey, nextCardLink } from "../features/tasks/diagram/utils/cardKeyboard";
import { __resetUndoables, flushUndoables } from "../hooks/common/useUndoableAction";
import type { TaskTableProps } from "../types/tasks";

const loadTaskGraph = vi.fn();
const patchTaskFields = vi.fn();
const deleteTaskDependency = vi.fn();
vi.mock("../features/tasks/diagram/services/loadTaskGraph", () => ({
    loadTaskGraph: (...args: unknown[]) => loadTaskGraph(...args),
}));
vi.mock("../features/tasks/diagram/services/patchTaskFields", () => ({
    patchTaskFields: (...args: unknown[]) => patchTaskFields(...args),
}));
vi.mock("../features/tasks/services/deleteTaskDependency", () => ({
    deleteTaskDependency: (...args: unknown[]) => deleteTaskDependency(...args),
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
type Line = { id: string; selected?: boolean; className?: string };
let flowProps: {
    onEdgesChange: (changes: { type: "select"; id: string; selected: boolean }[]) => void;
    edges: Line[];
    edgesFocusable?: boolean;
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

const press = (key: string, code = key, more: object = {}) => ({
    key,
    code,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    ...more,
});

describe("the link key", () => {
    it("is L without a modifier, on a non-Latin layout too", () => {
        expect(isCardLinkKey(press("l", "KeyL"))).toBe(true);
        expect(isCardLinkKey(press("L", "KeyL"))).toBe(true);
        expect(isCardLinkKey(press("д", "KeyL"))).toBe(true);
        // Another Latin letter on that physical key is not L.
        expect(isCardLinkKey(press("n", "KeyL"))).toBe(false);
        expect(isCardLinkKey(press("l", "KeyL", { ctrlKey: true }))).toBe(false);
        expect(isCardLinkKey(press("l", "KeyL", { metaKey: true }))).toBe(false);
    });

    it("walks a card's own lines and starts again after the last", () => {
        const links = [
            { id: "a", source: "1", target: "2" },
            { id: "b", source: "3", target: "4" },
            { id: "c", source: "2", target: "3" },
        ];
        expect(nextCardLink("2", links, null)).toMatchObject({ link: { id: "a" }, at: 1, of: 2 });
        expect(nextCardLink("2", links, "a")).toMatchObject({ link: { id: "c" }, at: 2, of: 2 });
        expect(nextCardLink("2", links, "c")).toMatchObject({ link: { id: "a" }, at: 1, of: 2 });
        expect(nextCardLink("9", links, null)).toBeNull();
    });
});

const row = (id: number, parentTaskId: number | null): TaskTableProps =>
    ({
        id: String(id),
        title: `task ${id}`,
        status: "Open",
        parentTaskId: parentTaskId == null ? null : String(parentTaskId),
        projectId: 1,
        tags: [],
    }) as unknown as TaskTableProps;

const node = (id: number) =>
    document.querySelector(`.react-flow__node[data-id="${id}"]`) as HTMLElement;
const picked = () => flowProps.edges.filter((e) => e.selected).map((e) => e.id);
const key = async (target: HTMLElement, k: string, code = k) => {
    let passedOn = true;
    await act(async () => {
        passedOn = fireEvent.keyDown(target, { key: k, code });
        await new Promise((r) => setTimeout(r, 50));
    });
    return passedOn;
};
const spoken = () => screen.getByRole("status").textContent;

const open = async () => {
    const outside = vi.fn();
    render(
        <CssVarsProvider>
            <div style={{ width: 800, height: 600 }} onKeyDown={(e) => outside(e.key)}>
                <TaskFlowCanvas
                    hideClosed={false}
                    myself={{ userId: "u1", teamId: "t1" } as never}
                    projectId={1}
                    rootTaskId={1}
                    usePM={{} as never}
                    useTM={
                        {
                            currentPreviewTaskId: -1,
                            setAllTasks: vi.fn(),
                            removeTaskDependency: async (id: number) =>
                                (await deleteTaskDependency(id, "tok")).ok,
                            refreshTaskStatuses: vi.fn().mockResolvedValue(undefined),
                            loadUpdatedTask: vi.fn().mockResolvedValue(undefined),
                        } as never
                    }
                    onCloseModal={vi.fn()}
                />
            </div>
        </CssVarsProvider>
    );
    // Task 2 has two lines: to its parent (1) and to task 3, which it blocks.
    await waitFor(() => expect(flowProps.edges.map((e) => e.id)).toHaveLength(3));
    const card = node(2);
    act(() => card.focus());
    return { card, outside };
};

describe("the task graph's lines by keyboard", { timeout: 20000 }, () => {
    beforeEach(() => {
        loadTaskGraph.mockReset();
        loadTaskGraph.mockImplementation(async () => ({
            rootTaskId: 1,
            tasks: [row(1, null), row(2, 1), row(3, 1)],
            externalTasks: [],
            dependencyEdges: [
                { dependencyId: 77, blockerTaskId: 2, blockedTaskId: 3, otherStatus: "Open" },
            ],
        }));
        patchTaskFields.mockReset();
        patchTaskFields.mockResolvedValue({ ok: true });
        deleteTaskDependency.mockReset();
        deleteTaskDependency.mockResolvedValue({ ok: true });
        vi.spyOn(console, "error").mockImplementation(() => {});
        __resetUndoables();
    });

    it("keeps the lines out of the Tab order", async () => {
        await open();
        expect(flowProps.edgesFocusable).toBe(false);
    });

    it("L picks the card's lines one at a time and says which", async () => {
        const { card } = await open();
        await key(card, "l", "KeyL");
        const first = picked();
        expect(first).toHaveLength(1);
        expect(spoken()).toContain("(1/2)");
        // The line stands out, and so do the two cards it joins.
        expect(document.querySelectorAll(".react-flow__node.gp-picked-end")).toHaveLength(2);
        expect(
            flowProps.edges.filter((e) => e.className?.includes("gp-picked-line"))
        ).toHaveLength(1);
        await key(card, "l", "KeyL");
        expect(picked()).toHaveLength(1);
        expect(picked()).not.toEqual(first);
        expect(spoken()).toContain("(2/2)");
        expect(document.activeElement).toBe(card);
    });

    it.each([
        ["d-77", "task 3"],
        ["s-1-2", "task 1"],
    ])("Delete removes the picked line %s", async (edgeId, other) => {
        const { card } = await open();
        await key(card, "l", "KeyL");
        if (picked()[0] !== edgeId) await key(card, "l", "KeyL");
        expect(picked()).toEqual([edgeId]);
        expect(spoken()).toContain(other);
        await key(card, "Delete");
        // Gone from the canvas at once, written when the Undo toast ends (MIP-3190).
        expect(flowProps.edges.map((e) => e.id)).not.toContain(edgeId);
        await act(async () => flushUndoables("next"));
        if (edgeId === "d-77") {
            expect(deleteTaskDependency).toHaveBeenCalledWith(77, "tok");
            expect(patchTaskFields).not.toHaveBeenCalled();
        } else {
            expect(patchTaskFields).toHaveBeenCalledWith(
                2,
                { parent_task_id: null, milestone: null },
                "tok",
                expect.anything()
            );
            expect(deleteTaskDependency).not.toHaveBeenCalled();
        }
    });

    it("Escape lets the line go without closing what is around the graph", async () => {
        const { card, outside } = await open();
        await key(card, "l", "KeyL");
        outside.mockClear();
        await key(card, "Escape");
        expect(picked()).toEqual([]);
        expect(spoken()).toBe("");
        expect(document.querySelectorAll(".gp-picked-end")).toHaveLength(0);
        expect(outside).not.toHaveBeenCalled();
        // With nothing picked, Escape is the dialog's again.
        await key(card, "Escape");
        expect(outside).toHaveBeenCalledWith("Escape");
    });

    it("Escape is the dialog's again once the picked line was removed", async () => {
        const { card, outside } = await open();
        await key(card, "l", "KeyL");
        await key(card, "Delete");
        expect(spoken()).toBe("");
        outside.mockClear();
        await key(card, "Escape");
        expect(outside).toHaveBeenCalledWith("Escape");
    });

    it("forgets the pick when the line stops being selected, and L starts again", async () => {
        const { card } = await open();
        await key(card, "l", "KeyL");
        const [first] = picked();
        // As after a refresh that redraws the line, or a click that deselects it.
        act(() => flowProps.onEdgesChange([{ type: "select", id: first, selected: false }]));
        await waitFor(() => expect(spoken()).toBe(""));
        await key(card, "l", "KeyL");
        expect(picked()).toEqual([first]);
        expect(spoken()).toContain("(1/2)");
    });

    it("lets the line go when the focus leaves the card", async () => {
        const { card } = await open();
        await key(card, "l", "KeyL");
        await key(card, "ArrowUp");
        expect(document.activeElement).toBe(node(1));
        expect(picked()).toEqual([]);
        await key(node(1), "Delete");
        expect(deleteTaskDependency).not.toHaveBeenCalled();
        expect(patchTaskFields).not.toHaveBeenCalled();
    });
});
