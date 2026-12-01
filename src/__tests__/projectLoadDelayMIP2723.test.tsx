import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useProjectManagement } from "../hooks/common/useProjectManagement";
import type { UserProps } from "../types/admin";

// MIP-2723: the project list used to start 500 ms after everything was ready, on every page load.
// The wait is only for a team switch that is still wiping the old team's local stores.

const h = vi.hoisted(() => ({ loadTeamProjects: vi.fn() }));
vi.mock("../features/tasks/services/loadTeamProjects", () => ({
    loadTeamProjects: h.loadTeamProjects,
}));
vi.mock("../services/api", () => ({ authApi: vi.fn(() => null) }));

const me = (over: Partial<UserProps> = {}) =>
    ({ userId: "u1", teamId: "t1", teamName: "T", ...over }) as UserProps;

beforeEach(() => {
    vi.useFakeTimers();
    h.loadTeamProjects.mockReset();
    h.loadTeamProjects.mockResolvedValue(undefined);
    localStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe("useProjectManagement: when the project list is first asked for (MIP-2723)", () => {
    it("starts on the next tick of a plain page load, with no 500 ms wait", async () => {
        renderHook(() => useProjectManagement(me(), "tok", "t1"));
        expect(h.loadTeamProjects).not.toHaveBeenCalled(); // not synchronously inside the render
        await vi.advanceTimersByTimeAsync(0);
        expect(h.loadTeamProjects).toHaveBeenCalledTimes(1);
    });

    it("still waits 500 ms while a team switch is settling (currentTeamId is still the old team)", async () => {
        renderHook(() => useProjectManagement(me({ teamId: "t2" }), "tok", "t1"));
        await vi.advanceTimersByTimeAsync(499);
        expect(h.loadTeamProjects).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(h.loadTeamProjects).toHaveBeenCalledTimes(1);
    });

    it("starts on a first load too, when no current team is known yet", async () => {
        renderHook(() => useProjectManagement(me(), "tok", ""));
        await vi.advanceTimersByTimeAsync(0);
        expect(h.loadTeamProjects).toHaveBeenCalledTimes(1);
    });

    it("does nothing before the user and the team are known", async () => {
        renderHook(() => useProjectManagement(me({ userId: "", teamId: "" }), "tok", ""));
        await vi.advanceTimersByTimeAsync(2000);
        expect(h.loadTeamProjects).not.toHaveBeenCalled();
    });
});
