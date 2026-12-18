/**
 * MIP-3305: a cold load (and the demo sign-in) runs the boot hooks once BEFORE the token exists.
 * The team lookup and the project list used to go out anyway, find no token and log
 * "Unauthorized ... token was not found" three times. They now wait; the token's arrival
 * (a key of both effects) starts them.
 */
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { findTeam } from "../../features/admin/services/findTeam";
import { loadMyTeams } from "../../features/admin/services/loadMyTeams";
import { loadTeamProjects } from "../../features/tasks/services/loadTeamProjects";
import { useProjectManagement } from "../../hooks/common/useProjectManagement";
import { useTeamManagement } from "../../hooks/common/useTeamManagement";
import { UserProps } from "../../types/admin";

vi.mock("../../db/workers/channels", () => ({
    usersChannel: { request: vi.fn(async () => ({})) },
    tasksChannel: { request: vi.fn(async () => []) },
}));
vi.mock("../../features/admin/services/popTeamMembers", () => ({
    popTeamMembers: vi.fn(async () => []),
}));
vi.mock("../../features/admin/services/findTeam", () => ({
    findTeam: vi.fn(async () => ({ exist: false })),
}));
vi.mock("../../features/admin/services/loadMyTeams", () => ({
    loadMyTeams: vi.fn(async () => []),
}));
vi.mock("../../features/admin/services/joinTeam", () => ({ joinTeam: vi.fn(async () => null) }));
vi.mock("../../features/tasks/services/loadTeamProjects", () => ({
    loadTeamProjects: vi.fn(async () => undefined),
}));
vi.mock("../../features/tasks/services/loadProjectTasks", () => {
    const load = vi.fn(async () => []);
    return { loadProjectTasks: load, loadProjectTasksAtBoot: load };
});

const myself = {
    userId: "u1",
    teamId: "t1",
    teamName: "T",
    userName: "Me",
} as unknown as UserProps;

beforeEach(() => {
    vi.clearAllMocks();
});

describe("boot hooks wait for the token", () => {
    it("asks for the team and the team list only once the token is there", async () => {
        const view = renderHook(({ token }) => useTeamManagement(myself, token), {
            initialProps: { token: null as string | null },
        });
        await Promise.resolve();
        expect(findTeam).not.toHaveBeenCalled();
        expect(loadMyTeams).not.toHaveBeenCalled();

        view.rerender({ token: "tok" });
        await waitFor(() => expect(findTeam).toHaveBeenCalledTimes(1));
        expect(loadMyTeams).toHaveBeenCalledTimes(1);
    });

    it("asks for the project list only once the token is there", async () => {
        vi.useFakeTimers();
        try {
            const view = renderHook(({ token }) => useProjectManagement(myself, token, "t1"), {
                initialProps: { token: null as string | null },
            });
            await vi.advanceTimersByTimeAsync(10);
            expect(loadTeamProjects).not.toHaveBeenCalled();

            view.rerender({ token: "tok" });
            await vi.advanceTimersByTimeAsync(10);
            expect(loadTeamProjects).toHaveBeenCalled();
        } finally {
            vi.useRealTimers();
        }
    });
});
