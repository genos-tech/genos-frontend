import { CssVarsProvider } from "@mui/joy/styles";
import { render, renderHook, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SchedulesSection } from "../components/layout/schedules/SchedulesSection";
import { useTeamConnections } from "../features/admin/components/team/useTeamConnections";
import { invalidateTaskCards } from "../features/chat/taskCards/taskCardStore";
import { useLiveTaskCard } from "../features/chat/taskCards/useLiveTaskCard";
import { SkillEditor } from "../features/genos/skills/SkillEditor";
import { SkillsEntryCard } from "../features/genos/skills/SkillsEntryCard";
import { useRunnableSkills } from "../features/genos/skills/useRunnableSkills";
import { useGenosSessions } from "../features/genos/useGenosSessions";
import { useAgentsToday } from "../features/today/useAgentsToday";

const auth = vi.hoisted(() => ({ accessToken: "" }));
vi.mock("../context/authState", () => ({
    useAuth: () => auth,
    useOptionalAccessToken: () => auth.accessToken,
}));
vi.mock("../context/HashMentionDataContext", () => ({
    useHashMentionData: () => ({ myself: { teamId: "t1" }, projects: [] }),
}));

// Every load stays pending: the test counts how often it is asked, not what it answers.
const pending = vi.hoisted(() => () => vi.fn(() => new Promise<never>(() => {})));
const loads = vi.hoisted(() => ({
    fetchTeamConnections: pending(),
    fetchSkill: pending(),
    fetchSkills: pending(),
    fetchRunnableSkills: pending(),
    fetchAgentSessions: pending(),
    loadAgentsToday: pending(),
    listSchedules: pending(),
    fetchTaskCards: vi.fn(async () => []),
}));
vi.mock("../features/chat/taskCards/taskCardApi", async (load) => ({
    ...(await load<object>()),
    fetchTaskCards: loads.fetchTaskCards,
}));
vi.mock("../features/admin/services/teamConnections", async (load) => ({
    ...(await load<object>()),
    fetchTeamConnections: loads.fetchTeamConnections,
}));
vi.mock("../features/genos/skills/skillsApi", async (load) => ({
    ...(await load<object>()),
    fetchSkill: loads.fetchSkill,
    fetchSkills: loads.fetchSkills,
    fetchRunnableSkills: loads.fetchRunnableSkills,
}));
vi.mock("../services/agentApi", async (load) => ({
    ...(await load<object>()),
    fetchAgentSessions: loads.fetchAgentSessions,
}));
vi.mock("../features/today/agentsToday", async (load) => ({
    ...(await load<object>()),
    loadAgentsToday: loads.loadAgentsToday,
}));
vi.mock("../services/schedules", async (load) => ({
    ...(await load<object>()),
    listSchedules: loads.listSchedules,
}));

/** A readable access token for `userId`; `n` makes each renewal a different string. */
const jwt = (userId: string, n: number) =>
    `h.${btoa(JSON.stringify({ user_id: userId, exp: 2_000_000_000 + n }))}.s`;

/** Mount, renew, then switch account: one load, still one, then a second. */
const expectReloadOnlyForAnotherAccount = (
    load: ReturnType<typeof vi.fn>,
    rerender: () => void
) => {
    expect(load).toHaveBeenCalledTimes(1);
    auth.accessToken = jwt("a", 2);
    rerender();
    expect(load).toHaveBeenCalledTimes(1);
    auth.accessToken = jwt("b", 1);
    rerender();
    expect(load).toHaveBeenCalledTimes(2);
};

const page = (child: React.ReactNode) => (
    <MemoryRouter>
        <CssVarsProvider>{child}</CssVarsProvider>
    </MemoryRouter>
);

describe("an open surface is not loaded again by a token renewal (MIP-2719)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        auth.accessToken = jwt("a", 1);
    });

    it("connected teams (kept mounted by the closed new-group dialog)", () => {
        const view = renderHook(() => useTeamConnections("t1"));
        expectReloadOnlyForAnotherAccount(loads.fetchTeamConnections, () => view.rerender());
    });

    it("the skills a member can run", () => {
        const view = renderHook(() => useRunnableSkills());
        expectReloadOnlyForAnotherAccount(loads.fetchRunnableSkills, () => view.rerender());
    });

    it("the Genos conversation list", () => {
        const view = renderHook(() =>
            useGenosSessions({ accessToken: auth.accessToken, teamId: "t1", refreshKey: 0 })
        );
        expectReloadOnlyForAnotherAccount(loads.fetchAgentSessions, () => view.rerender());
    });

    it("agents today", () => {
        const view = renderHook(() => useAgentsToday(auth.accessToken, "t1", "u"));
        expectReloadOnlyForAnotherAccount(loads.loadAgentsToday, () => view.rerender());
    });

    it("the skills card in settings", () => {
        const ui = () => page(<SkillsEntryCard teamId="t1" onOpen={() => {}} />);
        const view = render(ui());
        expectReloadOnlyForAnotherAccount(loads.fetchSkills, () => view.rerender(ui()));
    });

    it("the skill editor, so unsaved edits stay", () => {
        const host = {} as React.ComponentProps<typeof SkillEditor>["host"];
        const onBack = () => {};
        const ui = () =>
            page(<SkillEditor host={host} skillId="s1" teamId="t1" onBack={onBack} />);
        const view = render(ui());
        expectReloadOnlyForAnotherAccount(loads.fetchSkill, () => view.rerender(ui()));
    });

    it("the schedules list, so an open form stays", () => {
        const ui = () => page(<SchedulesSection teamId="t1" />);
        const view = render(ui());
        expectReloadOnlyForAnotherAccount(loads.listSchedules, () => view.rerender(ui()));
    });

    it("task cards are not read again, and a later change is read with the new token", async () => {
        const view = renderHook(() => useLiveTaskCard(7, "s1", "a"));
        await waitFor(() => expect(loads.fetchTaskCards).toHaveBeenCalledTimes(1));
        auth.accessToken = jwt("a", 2);
        view.rerender();
        expect(loads.fetchTaskCards).toHaveBeenCalledTimes(1);
        invalidateTaskCards([7]);
        await waitFor(() => expect(loads.fetchTaskCards).toHaveBeenCalledTimes(2));
        expect(loads.fetchTaskCards).toHaveBeenLastCalledWith(auth.accessToken, [7]);
    });
});
