/**
 * MIP-3111: the task graph's data (loading, edits, refresh) lives in `useTaskGraphData`, so a
 * second view can draw the same graph. The behaviour is the one the canvas had: an edit is
 * mirrored into every cache without moving the camera, a new card keeps its accent and is
 * placed without re-framing.
 */
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useTaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import { tasks as en } from "../i18n/locales/en/tasks";

const loadTaskGraph = vi.fn();
const patchTaskFields = vi.fn();
const createDiagramSubtask = vi.fn();
const invalidateCachedFullTask = vi.fn();
const forgetInFlightTask = vi.fn();
const addTask = vi.fn();

vi.mock("../features/tasks/diagram/services/loadTaskGraph", () => ({
    loadTaskGraph: (...a: unknown[]) => loadTaskGraph(...a),
}));
vi.mock("../features/tasks/diagram/services/loadMilestoneBurndown", () => ({
    loadMilestoneBurndown: vi.fn().mockResolvedValue(null),
}));
vi.mock("../features/tasks/diagram/services/patchTaskFields", () => ({
    patchTaskFields: (...a: unknown[]) => patchTaskFields(...a),
}));
vi.mock("../features/tasks/diagram/services/createDiagramSubtask", () => ({
    createDiagramSubtask: (...a: unknown[]) => createDiagramSubtask(...a),
}));
vi.mock("../db/services/task-full.service", () => ({
    invalidateCachedFullTask: (...a: unknown[]) => invalidateCachedFullTask(...a),
}));
vi.mock("../features/tasks/services/taskLoadInFlight", () => ({
    forgetInFlightTask: (...a: unknown[]) => forgetInFlightTask(...a),
}));
vi.mock("../features/tasks/services/addTask", () => ({
    addTask: (...a: unknown[]) => addTask(...a),
}));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));

const row = (id: number, extra: Record<string, unknown> = {}) => ({
    id: String(id),
    displayId: `MIP-${id}`,
    title: `Task ${id}`,
    status: "Open",
    parentTaskId: id === 5 ? null : "5",
    projectId: 1,
    isMilestone: id === 5,
    milestoneId: 9,
    tags: [],
    ...extra,
});
const graph = () => ({
    rootTaskId: 5,
    tasks: [row(5), row(6)],
    externalTasks: [],
    dependencyEdges: [],
    dependenciesIncomplete: false,
});

const setup = (opts: Record<string, unknown> = {}) => {
    const useTM = {
        currentPreviewTaskId: -1,
        setAllTasks: vi.fn(),
        loadUpdatedTask: vi.fn(),
        setCurrentPreviewTaskId: vi.fn(),
    };
    const hook = renderHook(() =>
        useTaskGraphData({
            myself: { userId: "u1", teamId: "t1" } as never,
            projectId: 1,
            rootTaskId: 5,
            useTM: useTM as never,
            usePM: {} as never,
            onCloseModal: vi.fn(),
            diagramZIndex: 9999,
            ...opts,
        })
    );
    return { ...hook, useTM };
};

describe("useTaskGraphData", () => {
    beforeEach(() => {
        for (const m of [
            loadTaskGraph,
            patchTaskFields,
            createDiagramSubtask,
            invalidateCachedFullTask,
            forgetInFlightTask,
            addTask,
        ])
            m.mockReset();
        loadTaskGraph.mockImplementation(async () => graph());
    });

    it("loads once, asks for one framed layout and publishes the overview", async () => {
        const { result } = setup();
        expect(result.current.loading).toBe(true);
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(loadTaskGraph).toHaveBeenCalledTimes(1);
        expect(result.current.graph?.tasks).toHaveLength(2);
        expect(result.current.layoutRequest).toEqual({ id: 1, fit: true });
        expect(result.current.overview?.total).toBeGreaterThan(0);
    });

    it("does not load, or compute an overview, when closed or not asked for", async () => {
        const closed = setup({ enabled: false });
        await new Promise((r) => setTimeout(r, 20));
        expect(loadTaskGraph).not.toHaveBeenCalled();
        expect(closed.result.current.graph).toBeNull();

        const bare = setup({ withOverview: false });
        await waitFor(() => expect(bare.result.current.loading).toBe(false));
        expect(bare.result.current.overview).toBeNull();
    });

    it("says so when the graph cannot be loaded", async () => {
        loadTaskGraph.mockResolvedValue(null);
        const { result } = setup();
        await waitFor(() => expect(result.current.error).toBe(en.diagram.errors.load));
        expect(result.current.loading).toBe(false);
    });

    it("an edit is mirrored into every cache and does not ask for a layout", async () => {
        patchTaskFields.mockResolvedValue({ ok: true });
        const { result, useTM } = setup();
        await waitFor(() => expect(result.current.loading).toBe(false));
        const before = result.current.layoutRequest;
        let ok = false;
        await act(async () => {
            ok = await result.current.changeTask(6, { title: "Renamed" });
        });
        expect(ok).toBe(true);
        expect(result.current.graph?.tasks.find((t) => t.id === "6")?.title).toBe("Renamed");
        expect(result.current.getGraph()?.tasks.find((t) => t.id === "6")?.title).toBe("Renamed");
        expect(useTM.setAllTasks).toHaveBeenCalled();
        expect(invalidateCachedFullTask).toHaveBeenCalledWith(6);
        expect(forgetInFlightTask).toHaveBeenCalledWith(6);
        expect(addTask).toHaveBeenCalled();
        expect(result.current.layoutRequest).toBe(before);
    });

    it("a refused edit sets the error and changes nothing", async () => {
        patchTaskFields.mockResolvedValue({ ok: false, error: "No." });
        const { result, useTM } = setup();
        await waitFor(() => expect(result.current.loading).toBe(false));
        let ok = true;
        await act(async () => {
            ok = await result.current.changeTask(6, { title: "Renamed" });
        });
        expect(ok).toBe(false);
        expect(result.current.error).toBe("No.");
        expect(useTM.setAllTasks).not.toHaveBeenCalled();
        expect(result.current.getGraph()?.tasks.find((t) => t.id === "6")?.title).toBe("Task 6");
    });

    it("a new sub-task is added in place, keeps its accent and does not re-frame", async () => {
        createDiagramSubtask.mockResolvedValue({ ok: true, taskId: 77, displayId: "MIP-77" });
        const { result, useTM } = setup();
        await waitFor(() => expect(result.current.loading).toBe(false));
        await act(async () => {
            await result.current.addSubtask(6);
        });
        expect(loadTaskGraph).toHaveBeenCalledTimes(1);
        expect(result.current.getGraph()?.tasks.map((t) => t.id)).toContain("77");
        expect(result.current.newTaskIdsRef.current.has(77)).toBe(true);
        expect(result.current.layoutRequest.fit).toBe(false);
        expect(result.current.layoutRequest.id).toBe(2);
        expect(useTM.loadUpdatedTask).toHaveBeenCalledWith(1);
    });
    // MIP-3123: the header pill reads `overview`, which must follow every change of the graph.
    it("the header count follows an added sub-task", async () => {
        createDiagramSubtask.mockResolvedValue({ ok: true, taskId: 77, displayId: "MIP-77" });
        const { result } = setup();
        await waitFor(() => expect(result.current.loading).toBe(false));
        const before = result.current.overview?.total ?? 0;
        await act(async () => {
            await result.current.addSubtask(6);
        });
        expect(result.current.overview?.total).toBe(before + 1);
    });

    it("the header count follows a status change", async () => {
        patchTaskFields.mockResolvedValue({ ok: true });
        const { result } = setup();
        await waitFor(() => expect(result.current.loading).toBe(false));
        const before = result.current.overview?.closed ?? 0;
        await act(async () => {
            await result.current.changeTask(6, { status: "Closed" });
        });
        expect(result.current.overview?.closed).toBe(before + 1);
    });

    it("stamps the graph again when the project's working days arrive late (MIP-3182)", async () => {
        loadTaskGraph.mockImplementation(async () => graph());
        const usePM = { teamProjects: [] as { projectId: number; workingDays: number[] }[] };
        const { result, rerender } = setup({ usePM: usePM as never });
        await waitFor(() => expect(result.current.graph).not.toBeNull());
        expect(result.current.getGraph()?.workingDays).toBeUndefined();
        const layout = result.current.layoutRequest.id;

        usePM.teamProjects = [{ projectId: 1, workingDays: [6, 7] }];
        rerender();

        // The canvas reads `getGraph` and redraws on a new layout request.
        await waitFor(() => expect(result.current.getGraph()?.workingDays).toEqual([6, 7]));
        expect(result.current.graph?.workingDays).toEqual([6, 7]);
        expect(result.current.layoutRequest).toEqual({ id: layout + 1, fit: false });
    });
});
