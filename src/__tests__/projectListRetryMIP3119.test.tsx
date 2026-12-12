import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useProjectManagement } from "../hooks/common/useProjectManagement";
import { syncStatus } from "../services/syncStatus";
import type { UserProps } from "../types/admin";

// MIP-3119: a task link opened while the API is down stayed on "No project selected" after the
// API came back. A failed project-list load now retries on its own, with a growing wait, until
// the list answers.

const h = vi.hoisted(() => ({ loadTeamProjects: vi.fn() }));
vi.mock("../features/tasks/services/loadTeamProjects", () => ({
    loadTeamProjects: h.loadTeamProjects,
}));
vi.mock("../services/api", () => ({ authApi: vi.fn(() => null) }));

const me = { userId: "u1", teamId: "t1", teamName: "T" } as UserProps;
const project = { projectId: 1, projectName: "P", isJoined: true, archived: false };

beforeEach(() => {
    vi.useFakeTimers();
    syncStatus.__reset();
    h.loadTeamProjects.mockReset();
    localStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe("useProjectManagement: a failed project list retries by itself (MIP-3119)", () => {
    it("loads the list once the API is back, with no reload", async () => {
        h.loadTeamProjects
            .mockResolvedValueOnce(undefined) // API down
            .mockResolvedValueOnce(undefined) // still down
            .mockResolvedValue([project]); // back
        const { result } = renderHook(() => useProjectManagement(me, "tok", "t1"));
        await act(async () => {
            await vi.advanceTimersByTimeAsync(0);
        });
        expect(result.current.teamProjects).toHaveLength(0);
        expect(syncStatus.getSnapshot().failed).toContain("projects");

        await act(async () => {
            await vi.advanceTimersByTimeAsync(60_000);
        });
        expect(h.loadTeamProjects).toHaveBeenCalledTimes(3);
        expect(result.current.teamProjects).toHaveLength(1);
        expect(syncStatus.getSnapshot().failed).not.toContain("projects");
    });

    it("waits longer between tries and stops once the list answered", async () => {
        h.loadTeamProjects.mockResolvedValue(undefined);
        const { unmount } = renderHook(() => useProjectManagement(me, "tok", "t1"));
        await act(async () => {
            await vi.advanceTimersByTimeAsync(0);
        });
        expect(h.loadTeamProjects).toHaveBeenCalledTimes(1);
        await act(async () => {
            await vi.advanceTimersByTimeAsync(1_000);
        });
        expect(h.loadTeamProjects).toHaveBeenCalledTimes(1); // first wait is longer than 1 s
        await act(async () => {
            await vi.advanceTimersByTimeAsync(2_000);
        });
        expect(h.loadTeamProjects).toHaveBeenCalledTimes(2);
        unmount();
        await act(async () => {
            await vi.advanceTimersByTimeAsync(120_000);
        });
        expect(h.loadTeamProjects).toHaveBeenCalledTimes(2); // no timer outlives the hook
    });

    it("does not retry a list that loaded and is empty", async () => {
        h.loadTeamProjects.mockResolvedValue([]);
        renderHook(() => useProjectManagement(me, "tok", "t1"));
        await act(async () => {
            await vi.advanceTimersByTimeAsync(120_000);
        });
        expect(h.loadTeamProjects).toHaveBeenCalledTimes(1);
        expect(syncStatus.getSnapshot().failed).not.toContain("projects");
    });
});

describe("useSyncFailure.answered (MIP-3119)", () => {
    it("is false until the list loaded, so an empty list is not read as 'no projects'", async () => {
        const { useSyncFailure } = await import("../services/syncStatus");
        const { result } = renderHook(() => useSyncFailure("projects"));
        expect(result.current.answered).toBe(false);
        act(() => syncStatus.report("projects", false));
        expect(result.current.answered).toBe(false);
        act(() => syncStatus.report("projects", true));
        expect(result.current.answered).toBe(true);
    });
});
