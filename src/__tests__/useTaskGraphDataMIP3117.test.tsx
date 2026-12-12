/**
 * MIP-3117: an edit that waits behind its Undo toast. It is drawn at once, written only when
 * the toast is gone, never written after Undo, and a refused write puts the old value back.
 */
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "../components/ui/feedback/toastStore";
import { useTaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import { __resetPendingTaskEdits } from "../features/tasks/diagram/services/pendingTaskEdits";
import { __resetUndoables, flushUndoables } from "../hooks/common/useUndoableAction";

const loadTaskGraph = vi.fn();
const patchTaskFields = vi.fn();
const putTaskFieldsOnExit = vi.fn();
const emitTaskMetadataSaved = vi.fn();

vi.mock("../features/tasks/diagram/services/loadTaskGraph", () => ({
    loadTaskGraph: (...a: unknown[]) => loadTaskGraph(...a),
}));
vi.mock("../features/tasks/diagram/services/loadMilestoneBurndown", () => ({
    loadMilestoneBurndown: vi.fn().mockResolvedValue(null),
}));
vi.mock("../features/tasks/diagram/services/patchTaskFields", () => ({
    patchTaskFields: (...a: unknown[]) => patchTaskFields(...a),
    putTaskFieldsOnExit: (...a: unknown[]) => putTaskFieldsOnExit(...a),
}));
vi.mock("../features/tasks/services/taskEvents", () => ({
    emitTaskMetadataSaved: () => emitTaskMetadataSaved(),
    emitTasksBulkChanged: vi.fn(),
    onTaskTouched: () => () => {},
}));
vi.mock("../db/services/task-full.service", () => ({ invalidateCachedFullTask: vi.fn() }));
vi.mock("../features/tasks/services/taskLoadInFlight", () => ({ forgetInFlightTask: vi.fn() }));
vi.mock("../features/tasks/services/addTask", () => ({ addTask: vi.fn() }));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));

const row = (extra: Record<string, unknown> = {}) => ({
    id: "6",
    displayId: "MIP-6",
    title: "Task 6",
    status: "Open",
    dueDate: "2026-12-07",
    assigneeId: "u1",
    assigneeName: "Zed",
    assigneeEmail: null,
    assigneeImgPath: null,
    parentTaskId: null,
    projectId: 1,
    tags: [],
    ...extra,
});
const graph = (extra: Record<string, unknown> = {}) => ({
    rootTaskId: 6,
    tasks: [row(extra)],
    externalTasks: [],
    dependencyEdges: [],
    dependenciesIncomplete: false,
});
const ben = { userId: "u2", name: "Ben", email: null, imgPath: null };

const setup = async () => {
    const useTM = {
        currentPreviewTaskId: -1,
        setAllTasks: vi.fn(),
        loadUpdatedTask: vi.fn(),
    };
    const hook = renderHook(() =>
        useTaskGraphData({
            myself: { userId: "u1", teamId: "t1" } as never,
            projectId: 1,
            rootTaskId: 6,
            useTM: useTM as never,
            usePM: {} as never,
            onCloseModal: vi.fn(),
            diagramZIndex: 9999,
            withOverview: false,
        })
    );
    await waitFor(() => expect(hook.result.current.loading).toBe(false));
    return { ...hook, useTM };
};

const give = (hook: Awaited<ReturnType<typeof setup>>) =>
    act(() =>
        hook.result.current.changeTaskLater(
            6,
            { assignee: ben },
            { message: "MIP-6 given to Ben", label: "MIP-6" }
        )
    );
const holder = (hook: Awaited<ReturnType<typeof setup>>) =>
    hook.result.current.graph?.tasks[0].assigneeId;

let undo: () => void;
let gone: () => Promise<void>;
let errors: unknown[];

describe("an edit that waits behind Undo", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        __resetUndoables();
        __resetPendingTaskEdits();
        errors = [];
        loadTaskGraph.mockImplementation(async () => graph());
        patchTaskFields.mockResolvedValue({ ok: true });
        vi.spyOn(toast, "undoable").mockImplementation((_message, onUndo, options) => {
            undo = onUndo;
            gone = () => act(async () => void options?.onClose?.("timeout"));
            return "toast-1";
        });
        vi.spyOn(toast, "error").mockImplementation((message) => {
            errors.push(message);
            return "toast-2";
        });
    });
    afterEach(() => vi.restoreAllMocks());

    it("draws it at once and writes it only when the toast is gone", async () => {
        const hook = await setup();
        give(hook);
        expect(holder(hook)).toBe("u2");
        expect(patchTaskFields).not.toHaveBeenCalled();
        await gone();
        expect(patchTaskFields.mock.calls).toEqual([
            [6, { assignee: "u2" }, "tok", { quiet: true }],
        ]);
        expect(holder(hook)).toBe("u2");
        expect(emitTaskMetadataSaved).toHaveBeenCalledTimes(1);
    });

    it("writes nothing after Undo and shows the old value", async () => {
        const hook = await setup();
        give(hook);
        act(() => undo());
        expect(holder(hook)).toBe("u1");
        await gone();
        expect(patchTaskFields).not.toHaveBeenCalled();
    });

    it("puts the old value back and says why when the write is refused", async () => {
        patchTaskFields.mockResolvedValue({ ok: false, status: 403, error: "nope" });
        const hook = await setup();
        give(hook);
        await gone();
        expect(holder(hook)).toBe("u1");
        expect(errors).toEqual(["MIP-6 was not changed. You can view it but not edit it."]);
        expect(hook.result.current.error).toBeNull();
    });

    it("stays drawn through a reload, and through the dialog closing and opening again", async () => {
        const first = await setup();
        give(first);
        await act(async () => void (await first.result.current.refresh()));
        expect(holder(first)).toBe("u2");
        first.unmount();
        const again = await setup();
        expect(holder(again)).toBe("u2");
    });

    it("writes nothing over a task changed in the meantime", async () => {
        const hook = await setup();
        give(hook);
        loadTaskGraph.mockImplementation(async () => graph({ assigneeId: "u3" }));
        await act(async () => void (await hook.result.current.refresh()));
        expect(holder(hook)).toBe("u3");
        await gone();
        expect(patchTaskFields).not.toHaveBeenCalled();
        expect(errors).toEqual(["MIP-6 was not changed. It was changed in the meantime."]);
    });

    it("writes the waiting edit before a newer one of the same task", async () => {
        const hook = await setup();
        give(hook);
        await act(async () => void (await hook.result.current.changeTask(6, { status: "WIP" })));
        expect(patchTaskFields.mock.calls.map((c) => c[1])).toEqual([
            { assignee: "u2" },
            { status: "WIP" },
        ]);
    });

    it("sends it on the way out when the page is closed", async () => {
        const hook = await setup();
        give(hook);
        act(() => flushUndoables("exit"));
        expect(putTaskFieldsOnExit).toHaveBeenCalledWith(6, { assignee: "u2" }, "tok");
    });

    it("leaves nothing waiting when the page only seemed to close", async () => {
        const hook = await setup();
        give(hook);
        act(() => flushUndoables("exit"));
        expect(holder(hook)).toBe("u2");
        await act(async () => void (await hook.result.current.changeTask(6, { status: "WIP" })));
        expect(patchTaskFields.mock.calls.map((c) => c[1])).toEqual([{ status: "WIP" }]);
    });

    it("keeps the new value in a diagram opened again during the wait", async () => {
        const first = await setup();
        give(first);
        first.unmount();
        const again = await setup();
        await gone();
        expect(patchTaskFields).toHaveBeenCalledTimes(1);
        expect(holder(again)).toBe("u2");
    });

    it("does not write over a change only a reopened diagram saw", async () => {
        const first = await setup();
        give(first);
        first.unmount();
        loadTaskGraph.mockImplementation(async () => graph({ assigneeId: "u3" }));
        await setup();
        await gone();
        expect(patchTaskFields).not.toHaveBeenCalled();
    });
});
