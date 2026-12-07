/**
 * MIP-3000: `loadTask` shows the copy from this device first and refreshes behind it. The refresh
 * goes only over that very copy; a refusal says so; a dropped connection leaves the copy.
 */
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { cachedDraw } from "../features/tasks/services/cachedDrawSlot";
import { layRowOverTask } from "../features/tasks/services/cachedTaskDraw";
import { changedSaveFields, taskSaveFields } from "../features/tasks/services/taskSaveFields";
import { useTaskManagement } from "../hooks/tasks/useTaskManagement";
import type { UserProps } from "../types/admin";
import type { TaskProps, TaskTableProps } from "../types/tasks";

const get = vi.fn();
const getCachedFullTask = vi.fn();
vi.mock("../services/api", () => ({ authApi: () => ({ get }) }));
vi.mock("../db/services/task-full.service", () => ({
    getCachedFullTask: (id: number) => getCachedFullTask(id),
    cacheFullTask: vi.fn(),
    invalidateCachedFullTask: vi.fn(),
}));

const myself = { teamId: "t1", userId: "u1" } as UserProps;
const task = (title: string, updatedAt = "2026-12-07 10:00:00+00:00") =>
    ({
        id: 7,
        title,
        updatedAt,
        project: { projectId: 1 },
        status: { code: 0, status: "Open" },
        priority: { code: 1, priority: "Normal" },
        effortLevel: { code: 1, level: "Low" },
        assignee: null,
        reporter: null,
        dueDate: "",
        tags: [],
        links: [],
        attachments: [],
    }) as unknown as TaskProps;

const refusal = (status: number) =>
    Object.assign(new Error("no"), { isAxiosError: true, response: { status, data: {} } });

/** A server answer the test lets through when it wants to. */
const held = () => {
    let release!: (value: unknown) => void;
    let fail!: (error: unknown) => void;
    get.mockReturnValue(
        new Promise((resolve, reject) => {
            release = resolve;
            fail = reject;
        })
    );
    return { release: (t: TaskProps) => release({ data: [t] }), fail };
};

const drawn = task("from this device");

const start = () => {
    const { result } = renderHook(() => useTaskManagement(myself, "token", 1));
    act(() => result.current.setCurrentPreviewTaskId(7));
    let done!: Promise<void>;
    act(() => {
        done = result.current.loadTask(1, 7);
    });
    return { result, done: () => act(() => done) };
};

describe("loadTask over a copy from this device", () => {
    beforeEach(() => {
        get.mockReset();
        getCachedFullTask.mockReset().mockResolvedValue(drawn);
        cachedDraw.current = vi.fn(async () => drawn);
        vi.spyOn(console, "error").mockImplementation(() => {});
    });

    it("shows it before the server answers, then the server's copy", async () => {
        const server = held();
        const { result, done } = start();
        await waitFor(() => expect(result.current.currentPreviewTask).toBe(drawn));

        server.release(task("from the server", "2026-12-07 11:00:00+00:00"));
        await done();

        await waitFor(() =>
            expect(result.current.currentPreviewTask?.title).toBe("from the server")
        );
        expect(get).toHaveBeenCalledTimes(1);
    });

    it("does not undo an edit made before the answer", async () => {
        const server = held();
        const { result, done } = start();
        await waitFor(() => expect(result.current.currentPreviewTask).toBe(drawn));
        act(() => result.current.setCurrentPreviewTask({ ...drawn, title: "my edit" }));

        server.release(task("from the server", "2026-12-07 11:00:00+00:00"));
        await done();
        await act(async () => {});

        expect(result.current.currentPreviewTask?.title).toBe("my edit");
    });

    it.each([403, 404])("says the task is refused on a %i", async (status) => {
        const server = held();
        const { result, done } = start();
        await waitFor(() => expect(result.current.currentPreviewTask).toBe(drawn));

        server.fail(refusal(status));
        await done();

        await waitFor(() => expect(result.current.previewLoadFailure?.kind).toBe("refused"));
        expect(result.current.previewLoadFailedTaskId).toBe(7);
    });

    it("keeps the copy, with no failure, when the server cannot be reached", async () => {
        const server = held();
        const { result, done } = start();
        await waitFor(() => expect(result.current.currentPreviewTask).toBe(drawn));

        server.fail(refusal(500));
        await done();
        await act(async () => {});

        expect(result.current.currentPreviewTask).toBe(drawn);
        expect(result.current.previewLoadFailedTaskId).toBeNull();
    });

    it("loads as before when there is nothing to draw", async () => {
        cachedDraw.current = vi.fn(async () => null);
        getCachedFullTask.mockResolvedValue(null);
        get.mockResolvedValue({ data: [task("from the server")] });

        const { result, done } = start();
        await done();

        expect(result.current.currentPreviewTask?.title).toBe("from the server");
    });
});

describe("the table row over the copy", () => {
    const row = {
        id: "7",
        title: "renamed elsewhere",
        status: "Closed",
        priority: "High",
        effortLevel: "Low",
        assigneeId: "u2",
        assigneeName: "Ada",
        dueDate: "2026-12-20",
        updatedAt: "2026-12-07 11:00:00+00:00",
        projectId: 1,
    } as unknown as TaskTableProps;

    it("shows what the table shows, and a save sends none of it back", () => {
        const laid = layRowOverTask(task("old title"), row);

        expect(laid.title).toBe("renamed elsewhere");
        expect(laid.status.status).toBe("Closed");
        expect(laid.assignee?.userId).toBe("u2");
        expect(laid.dueDate).toBe("2026-12-20");
        expect(changedSaveFields(taskSaveFields(laid), laid.storedFields)).toEqual({});
    });

    it("leaves a copy that is newer than the row as it is", () => {
        const newer = task("saved here", "2026-12-07 12:00:00+00:00");

        expect(layRowOverTask(newer, row)).toBe(newer);
    });
});
