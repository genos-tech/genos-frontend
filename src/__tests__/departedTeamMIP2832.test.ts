/** MIP-2832: a stored team that is no longer the person's is forgotten at boot. */
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useTeamManagement } from "../hooks/common/useTeamManagement";
import { isTeamWipePending } from "../services/hydrationState";
import type { UserProps } from "../types/admin";

const h = vi.hoisted(() => ({ loadMyTeams: vi.fn(), findTeam: vi.fn(), joinTeam: vi.fn() }));

vi.mock("../features/admin/services/loadMyTeams", () => ({
    loadMyTeams: (...a: unknown[]) => h.loadMyTeams(...a),
}));
vi.mock("../features/admin/services/findTeam", () => ({
    findTeam: (...a: unknown[]) => h.findTeam(...a),
}));
vi.mock("../features/admin/services/joinTeam", () => ({
    joinTeam: (...a: unknown[]) => h.joinTeam(...a),
}));
vi.mock("../db/workers/channels", () => ({
    usersChannel: { request: () => Promise.resolve({}) },
}));

const assign = vi.fn();
const boot = () =>
    renderHook(() => useTeamManagement({ teamId: "t1", userId: "u1" } as UserProps, "token"));

beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    localStorage.setItem("teamId", "t1");
    h.joinTeam.mockResolvedValue({ refused: true });
    h.findTeam.mockResolvedValue({ exist: true, teamDetails: { teamId: "t1" } });
    Object.defineProperty(window, "location", {
        configurable: true,
        value: { ...window.location, assign },
    });
});

describe("boot", () => {
    it("leaves a team the person's list no longer names", async () => {
        h.loadMyTeams.mockResolvedValue([{ teamId: "t2" }]);
        const { result } = boot();
        await waitFor(() => expect(assign).toHaveBeenCalledWith("/jointeam"));
        expect(localStorage.getItem("teamId")).toBeNull();
        expect(isTeamWipePending()).toBe(true);
        expect(result.current.currentTeam.isGuest).toBeUndefined();
    });

    it.each([
        ["a member", [{ teamId: "t1" }]],
        ["a guest", [{ teamId: "t1", isGuest: true }]],
        ["a failed list", undefined],
    ])("keeps the team for %s", async (_who, teams) => {
        h.loadMyTeams.mockResolvedValue(teams);
        const { result } = boot();
        await waitFor(() => expect(result.current.currentTeam.teamId).toBe("t1"));
        await waitFor(() => expect(h.loadMyTeams).toHaveBeenCalled());
        expect(assign).not.toHaveBeenCalled();
        expect(localStorage.getItem("teamId")).toBe("t1");
    });

    it("keeps a just-joined team the cached list has not caught up with", async () => {
        h.loadMyTeams.mockResolvedValue([]);
        h.joinTeam.mockResolvedValue({ teamId: "t1" });
        const { result } = boot();
        await waitFor(() => expect(result.current.currentTeam.teamId).toBe("t1"));
        await waitFor(() =>
            expect(h.joinTeam).toHaveBeenCalledWith("token", "t1", "u1", undefined, true)
        );
        expect(assign).not.toHaveBeenCalled();
    });

    it("ignores an answer about a team this browser has moved off", async () => {
        h.loadMyTeams.mockImplementation(async () => {
            localStorage.setItem("teamId", "t2");
            return [{ teamId: "t2" }];
        });
        boot();
        await waitFor(() => expect(h.loadMyTeams).toHaveBeenCalled());
        await Promise.resolve();
        expect(assign).not.toHaveBeenCalled();
    });
});
