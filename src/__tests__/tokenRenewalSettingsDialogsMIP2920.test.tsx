/**
 * A token renewal adds no request for settings panels and short-lived dialogs that are open
 * (MIP-2920): a sample of each kind. Every load stays pending: the test counts how often it
 * is asked. The same account with a renewed token asks once; another account asks again.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render, renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TeamConnectedAppsSection } from "../components/layout/TeamConnectedAppsSection";
import { useAgentQuiet } from "../components/layout/useAgentQuiet";
import { useEffortLevels } from "../features/genos/skills/useEffortLevels";
import { useCustomDashboards } from "../features/tasks/hooks/useCustomDashboards";
import { useBriefingToday } from "../features/today/useBriefingToday";
import { useProjectMemberIds } from "../hooks/tasks/useProjectMemberIds";

const auth = vi.hoisted(() => ({ accessToken: "" }));
vi.mock("../context/authState", () => ({
    useAuth: () => auth,
    useOptionalAccessToken: () => auth.accessToken,
}));

const pending = vi.hoisted(() => () => vi.fn(() => new Promise<never>(() => {})));
const loads = vi.hoisted(() => ({
    fetchAgentQuiet: pending(),
    fetchEffortLevels: pending(),
    loadBriefingToday: pending(),
    loadCustomDashboards: pending(),
    listTeamMcpConnections: pending(),
}));
vi.mock("../services/mcpConnections", async (load) => ({
    ...(await load<object>()),
    fetchAgentQuiet: loads.fetchAgentQuiet,
}));
vi.mock("../services/teamIntegrations", async (load) => ({
    ...(await load<object>()),
    listTeamMcpConnections: loads.listTeamMcpConnections,
}));
vi.mock("../features/genos/skills/skillsApi", async (load) => ({
    ...(await load<object>()),
    fetchEffortLevels: loads.fetchEffortLevels,
}));
vi.mock("../features/today/briefingToday", async (load) => ({
    ...(await load<object>()),
    loadBriefingToday: loads.loadBriefingToday,
}));
vi.mock("../features/tasks/services/loadCustomDashboards", async (load) => ({
    ...(await load<object>()),
    loadCustomDashboards: loads.loadCustomDashboards,
}));

const jwt = (userId: string, n: number) =>
    `h.${btoa(JSON.stringify({ user_id: userId, exp: 2_000_000_000 + n }))}.s`;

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

describe("an open settings panel or dialog is not loaded again by a token renewal (MIP-2920)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        auth.accessToken = jwt("a", 1);
    });

    it("the no-activity check", () => {
        const view = renderHook(() => useAgentQuiet(auth.accessToken, true));
        expectReloadOnlyForAnotherAccount(loads.fetchAgentQuiet, () => view.rerender());
    });

    it("the effort levels of the skill editor", () => {
        const view = renderHook(() => useEffortLevels());
        expectReloadOnlyForAnotherAccount(loads.fetchEffortLevels, () => view.rerender());
    });

    it("the briefing of the Today tab", () => {
        const view = renderHook(() => useBriefingToday(auth.accessToken, "t1", "a"));
        expectReloadOnlyForAnotherAccount(loads.loadBriefingToday, () => view.rerender());
    });

    it("the custom dashboards tab", () => {
        const view = renderHook(() => useCustomDashboards("t1", true));
        expectReloadOnlyForAnotherAccount(loads.loadCustomDashboards, () => view.rerender());
    });

    it("the team's connected apps", () => {
        const ui = () => (
            <MemoryRouter>
                <CssVarsProvider>
                    <TeamConnectedAppsSection teamId="t1" />
                </CssVarsProvider>
            </MemoryRouter>
        );
        const view = render(ui());
        expectReloadOnlyForAnotherAccount(loads.listTeamMcpConnections, () => view.rerender(ui()));
    });

    it("a project member refresh keeps its identity across a renewal", () => {
        const viewer = { userId: "a" } as never;
        const view = renderHook(() => useProjectMemberIds(7, auth.accessToken, viewer));
        const first = view.result.current.refresh;
        auth.accessToken = jwt("a", 2);
        view.rerender();
        expect(view.result.current.refresh).toBe(first);
    });
});
