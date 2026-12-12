/**
 * Undo of a Line map link puts the waiting task's status back (MIP-3169). The server blocks a
 * task that gains a blocker and opens one that loses its last; the fake data below does the same.
 */
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useLinks } from "../features/tasks/diagram/views/lineMap/useLinks";
import { I18nProvider } from "../i18n";

const undos: (() => void)[] = [];
vi.mock("../components/ui/feedback/toastStore", () => ({
    toast: {
        undoable: (_words: string, undo: () => void) => void undos.push(undo),
        warning: vi.fn(),
    },
}));

type Row = { id: string; status: string; customStatusId?: number | null };
type Edge = { dependencyId: number; blockerTaskId: number; blockedTaskId: number };
const WAITING = 3;

const setup = (status: string, customStatusId: number | null = null, edges: Edge[] = []) => {
    const rows: Row[] = [
        { id: "1", status: "Open" },
        { id: "2", status: "Open" },
        { id: "3", status, customStatusId },
    ];
    const graph = { tasks: rows, externalTasks: [], dependencyEdges: [...edges] };
    const set = (next: Partial<Row>) => Object.assign(rows[2], next);
    // The server's rule: only the status is written, and a status of another kind drops the
    // project's own.
    const rule = () => {
        const blocked = graph.dependencyEdges.some((e) => e.blockedTaskId === WAITING);
        const now = rows[2].status;
        if (blocked && ["Open", "WIP", "Pending"].includes(now))
            set({ status: "Blocked", customStatusId: null });
        else if (!blocked && now === "Blocked") set({ status: "Open", customStatusId: null });
    };
    let nextId = 10;
    // A closed graph dialog drops what it loaded; the next read brings it back.
    let closed = false;
    const data = {
        graph,
        getGraph: () => (closed ? null : graph),
        refresh: vi.fn(async () => {
            closed = false;
            return graph;
        }),
        addLink: vi.fn(async (blockerTaskId: number, blockedTaskId: number) => {
            const dependencyId = nextId++;
            graph.dependencyEdges.push({ dependencyId, blockerTaskId, blockedTaskId });
            rule();
            return dependencyId;
        }),
        removeLink: vi.fn(async (dependencyId: number) => {
            graph.dependencyEdges = graph.dependencyEdges.filter(
                (e) => e.dependencyId !== dependencyId
            );
            rule();
            return true;
        }),
        changeTask: vi.fn(
            async (_id: number, patch: { status: string; customStatusId?: number }) => {
                set({ status: patch.status, customStatusId: patch.customStatusId ?? null });
                return true;
            }
        ),
    };
    const { result } = renderHook(
        () =>
            useLinks({
                data: data as never,
                schedule: { today: "2026-12-12", byId: new Map(), tasks: [] } as never,
                info: new Map(),
                canLink: () => true,
            }),
        { wrapper: I18nProvider }
    );
    const flush = () => act(async () => new Promise((done) => setTimeout(done)));
    return {
        data,
        set,
        close: () => void ((closed = true), (data.graph = null as never)),
        now: () => [rows[2].status, rows[2].customStatusId ?? null],
        add: async (first: number) => {
            await act(async () => void (await result.current.add(first, WAITING)));
        },
        remove: async (first: number) => {
            await act(async () => void (await result.current.remove(first, WAITING)));
        },
        undo: async (index = undos.length - 1) => {
            act(() => undos[index]());
            await flush();
        },
    };
};

const link = (dependencyId: number, first: number): Edge => ({
    dependencyId,
    blockerTaskId: first,
    blockedTaskId: WAITING,
});

beforeEach(() => void (undos.length = 0));

describe("Undo of an added link", () => {
    it.each([
        ["WIP", null],
        ["Pending", null],
        ["Open", 5],
        ["WIP", 6],
    ])("brings back %s (project status %s)", async (status, custom) => {
        const view = setup(status as string, custom as number | null);
        await view.add(1);
        expect(view.now()).toEqual(["Blocked", null]);
        await view.undo();
        expect(view.now()).toEqual([status, custom]);
        expect(view.data.changeTask).toHaveBeenCalledTimes(1);
    });

    it("writes nothing for an Open task: the server opens it", async () => {
        const view = setup("Open");
        await view.add(1);
        await view.undo();
        expect(view.now()).toEqual(["Open", null]);
        expect(view.data.changeTask).not.toHaveBeenCalled();
    });

    it("leaves a task another link still blocks", async () => {
        const view = setup("Blocked", null, [link(1, 2)]);
        await view.add(1);
        await view.undo();
        expect(view.now()).toEqual(["Blocked", null]);
        expect(view.data.changeTask).not.toHaveBeenCalled();
    });

    it("leaves a status changed by hand since", async () => {
        const view = setup("WIP");
        await view.add(1);
        view.set({ status: "Open" });
        await view.undo();
        expect(view.now()).toEqual(["Open", null]);
        expect(view.data.changeTask).not.toHaveBeenCalled();
    });

    it("brings WIP back after the graph was closed", async () => {
        const view = setup("WIP");
        await view.add(1);
        view.close();
        await view.undo();
        expect(view.now()).toEqual(["WIP", null]);
    });

    it("leaves a status changed by hand while the graph was closed", async () => {
        const view = setup("WIP");
        await view.add(1);
        view.close();
        view.set({ status: "Open" });
        await view.undo();
        expect(view.now()).toEqual(["Open", null]);
        expect(view.data.changeTask).not.toHaveBeenCalled();
    });

    it("keeps a later hand-set Blocked, not a status from before a finished blocker", async () => {
        const view = setup("WIP");
        await view.add(1);
        // Task 1 is closed (the server opens task 3), which is then blocked by hand.
        view.data.graph.tasks[0].status = "Closed";
        view.set({ status: "Blocked" });
        await view.add(2);
        view.data.graph.dependencyEdges.splice(0, 1);
        await view.undo();
        expect(view.now()).toEqual(["Blocked", null]);
    });

    it.each([
        ["newest first", [1, 0]],
        ["oldest first", [0, 1]],
    ])("brings back WIP after two links, undone %s", async (_name, order) => {
        const view = setup("WIP");
        await view.add(1);
        await view.add(2);
        await view.undo(order[0]);
        expect(view.now()).toEqual(["Blocked", null]);
        await view.undo(order[1]);
        expect(view.now()).toEqual(["WIP", null]);
    });
});

describe("Undo of a removed link", () => {
    it.each(["WIP", "Pending"])("keeps a task %s as it was", async (status) => {
        const view = setup(status, null, [link(1, 1)]);
        await view.remove(1);
        await view.undo();
        expect(view.now()).toEqual([status, null]);
    });

    it("blocks a Blocked task again, with no write of its own", async () => {
        const view = setup("Blocked", null, [link(1, 1)]);
        await view.remove(1);
        expect(view.now()).toEqual(["Open", null]);
        await view.undo();
        expect(view.now()).toEqual(["Blocked", null]);
        expect(view.data.changeTask).not.toHaveBeenCalled();
    });
});
