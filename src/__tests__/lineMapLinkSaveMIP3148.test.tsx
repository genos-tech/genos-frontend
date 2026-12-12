/**
 * The save behind the Line map's links (MIP-3148): one write through the same path the task
 * preview uses, then the waiting task's status and the graph are read again.
 */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AuthContext } from "../context/authState";
import { useTaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import { I18nProvider } from "../i18n";

const loadTaskGraph = vi.fn().mockResolvedValue({
    rootTaskId: 1,
    tasks: [],
    externalTasks: [],
    dependencyEdges: [],
});
vi.mock("../features/tasks/diagram/services/loadTaskGraph", () => ({
    loadTaskGraph: (...args: unknown[]) => loadTaskGraph(...args),
}));
vi.mock("../features/tasks/hooks/useDeleteTask", () => ({ useDeleteTask: () => vi.fn() }));

const setup = (over: Record<string, unknown> = {}) => {
    const useTM = {
        addTaskDependency: vi.fn().mockResolvedValue({ ok: true, ref: { dependencyId: 9 } }),
        removeTaskDependency: vi.fn().mockResolvedValue(true),
        refreshTaskStatuses: vi.fn().mockResolvedValue(undefined),
        loadUpdatedTask: vi.fn().mockResolvedValue(undefined),
        ...over,
    };
    const { result } = renderHook(
        () =>
            useTaskGraphData({
                myself: {} as never,
                projectId: 3,
                rootTaskId: 1,
                useTM: useTM as never,
                usePM: {} as never,
                onCloseModal: vi.fn(),
                diagramZIndex: 1,
                enabled: false,
                withOverview: false,
            }),
        {
            wrapper: ({ children }) => (
                <AuthContext.Provider value={{ accessToken: "t", setAccessToken: vi.fn() }}>
                    <I18nProvider>{children}</I18nProvider>
                </AuthContext.Provider>
            ),
        }
    );
    return { useTM, result };
};

describe("saving a link", () => {
    it("adds once, then reads both statuses and the graph again", async () => {
        const { useTM, result } = setup();
        loadTaskGraph.mockClear();
        let id: number | null = null;
        await act(async () => void (id = await result.current.addLink(10, 11)));
        expect(id).toBe(9);
        expect(useTM.addTaskDependency).toHaveBeenCalledTimes(1);
        expect(useTM.addTaskDependency).toHaveBeenCalledWith({
            blockerTaskId: 10,
            blockedTaskId: 11,
            focusedTaskId: 11,
        });
        expect(useTM.refreshTaskStatuses).toHaveBeenCalledWith([
            { taskId: 10, projectId: 3 },
            { taskId: 11, projectId: 3 },
        ]);
        expect(loadTaskGraph).toHaveBeenCalledTimes(1);
    });

    it("says why the server refused, and reads nothing again", async () => {
        const { result } = setup({
            addTaskDependency: vi.fn().mockResolvedValue({ ok: false, error: "No." }),
        });
        loadTaskGraph.mockClear();
        let id: number | null = 0;
        await act(async () => void (id = await result.current.addLink(10, 11)));
        expect(id).toBeNull();
        expect(result.current.error).toBe("No.");
        expect(loadTaskGraph).not.toHaveBeenCalled();
    });

    it("removes once, and keeps the Undo when a status cannot be read again", async () => {
        const { useTM, result } = setup({
            refreshTaskStatuses: vi.fn().mockRejectedValue(new Error("offline")),
        });
        let ok = false;
        await act(async () => void (ok = await result.current.removeLink(9, 11)));
        expect(ok).toBe(true);
        expect(useTM.removeTaskDependency).toHaveBeenCalledTimes(1);
        expect(useTM.removeTaskDependency).toHaveBeenCalledWith(9, 11);
    });
});
