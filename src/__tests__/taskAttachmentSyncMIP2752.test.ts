// MIP-2752: files added on another device must show, even over a cached copy whose updated time
// looks current.
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useTaskManagement } from "../hooks/tasks/useTaskManagement";
import type { UserProps } from "../types/admin";
import type { TaskProps } from "../types/tasks";

const get = vi.fn();
const getCachedFullTask = vi.fn();
vi.mock("../services/api", () => ({ authApi: () => ({ get }) }));
vi.mock("../db/services/task-full.service", () => ({
    getCachedFullTask: (id: number) => getCachedFullTask(id),
    cacheFullTask: vi.fn(),
    invalidateCachedFullTask: vi.fn(),
}));

const task = (files: number[]) =>
    ({
        id: 7,
        title: "Files",
        updatedAt: "2026-12-05 10:00:00+00:00",
        attachments: files.map((attachment_id) => ({ attachment_id })),
    }) as unknown as TaskProps;
const myself = { teamId: "t1", userId: "u1" } as UserProps;
const shownFiles = (t: TaskProps | undefined) => t?.attachments.map((a) => a.attachment_id);

const open = async () => {
    const { result } = renderHook(() => useTaskManagement(myself, "token", 1));
    act(() => result.current.setCurrentPreviewTaskId(7));
    await act(() => result.current.loadTask(1, 7));
    return result;
};

describe("opening a task that is cached", () => {
    beforeEach(() => {
        get.mockReset();
        getCachedFullTask.mockReset();
    });

    it("shows files the server has and the cached copy lacks", async () => {
        getCachedFullTask.mockResolvedValue(task([]));
        get.mockResolvedValue({ data: [task([1, 2])] });

        const result = await open();

        await waitFor(() => expect(shownFiles(result.current.currentPreviewTask)).toEqual([1, 2]));
    });

    it("keeps the copy on screen when the server has nothing new", async () => {
        getCachedFullTask.mockResolvedValue(task([1]));
        get.mockResolvedValue({ data: [task([1])] });

        const result = await open();
        const first = result.current.currentPreviewTask;
        await waitFor(() => expect(get).toHaveBeenCalledTimes(1));
        await act(async () => {});

        expect(result.current.currentPreviewTask).toBe(first);
    });

    it("asks only once when there was no cached copy", async () => {
        getCachedFullTask.mockResolvedValue(null);
        get.mockResolvedValue({ data: [task([1])] });

        await open();
        await act(async () => {});

        expect(get).toHaveBeenCalledTimes(1);
    });
});
