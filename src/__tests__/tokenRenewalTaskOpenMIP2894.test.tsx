import { CssVarsProvider } from "@mui/joy/styles";
import { render, renderHook, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PlanUsageSection } from "../components/layout/settings/PlanUsageSection";
import { PrStatusCell } from "../features/integrations/components/PrStatusCell";
import {
    __resetProjectStatusActionsStore,
    useProjectStatusActions,
} from "../hooks/tasks/useProjectStatusActions";

const auth = vi.hoisted(() => ({ accessToken: "" }));
vi.mock("../context/authState", () => ({ useAuth: () => auth }));

const billing = vi.hoisted(() => ({
    fetchBillingConfig: vi.fn(async () => null),
    fetchBillingSubscription: vi.fn(async () => null),
}));
vi.mock("../services/billingApi", async (load) => ({ ...(await load<object>()), ...billing }));
const fetchAgentFeatures = vi.hoisted(() => vi.fn(async () => null));
vi.mock("../services/agentApi", async (load) => ({
    ...(await load<object>()),
    fetchAgentFeatures,
}));
const loadLinkedPullsBatched = vi.hoisted(() => vi.fn(async () => []));
vi.mock("../features/integrations/services/github", async (load) => ({
    ...(await load<object>()),
    loadLinkedPullsBatched,
}));
const loadProjectStatusActions = vi.hoisted(() =>
    vi.fn(async () => ({ actions: [], canManage: false, canAct: true }))
);
vi.mock("../features/tasks/services/projectStatusActions", async (load) => ({
    ...(await load<object>()),
    loadProjectStatusActions,
}));

/** A readable access token for `userId`; `n` makes each renewal a different string. */
const jwt = (userId: string, n: number) =>
    `h.${btoa(JSON.stringify({ user_id: userId, exp: 2_000_000_000 + n }))}.s`;

describe("with a task open, a token renewal asks for nothing again (MIP-2894)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        __resetProjectStatusActionsStore();
        auth.accessToken = jwt("a", 1);
    });
    afterEach(() => vi.useRealTimers());

    it("plan and usage: features, billing config and subscription", async () => {
        const ui = () => (
            <MemoryRouter>
                <CssVarsProvider>
                    <PlanUsageSection />
                </CssVarsProvider>
            </MemoryRouter>
        );
        const view = render(ui());
        await waitFor(() => expect(billing.fetchBillingSubscription).toHaveBeenCalledTimes(1));
        auth.accessToken = jwt("a", 2);
        view.rerender(ui());
        expect(fetchAgentFeatures).toHaveBeenCalledTimes(1);
        expect(billing.fetchBillingConfig).toHaveBeenCalledTimes(1);
        expect(billing.fetchBillingSubscription).toHaveBeenCalledTimes(1);
        // Another account still reads its own.
        auth.accessToken = jwt("b", 1);
        view.rerender(ui());
        expect(billing.fetchBillingSubscription).toHaveBeenLastCalledWith(auth.accessToken);
        expect(billing.fetchBillingSubscription).toHaveBeenCalledTimes(2);
    });

    it("the PR cell of a task", async () => {
        const ui = (token: string) => (
            <CssVarsProvider>
                <PrStatusCell accessToken={token} taskId={7} />
            </CssVarsProvider>
        );
        const view = render(ui(jwt("a", 1)));
        await waitFor(() => expect(loadLinkedPullsBatched).toHaveBeenCalledTimes(1));
        view.rerender(ui(jwt("a", 2)));
        expect(loadLinkedPullsBatched).toHaveBeenCalledTimes(1);
        view.rerender(ui(jwt("b", 1)));
        expect(loadLinkedPullsBatched).toHaveBeenCalledTimes(2);
    });

    it("quick status buttons, even when the list is old enough to read again", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        const view = renderHook(({ token }) => useProjectStatusActions(1, token), {
            initialProps: { token: jwt("a", 1) },
        });
        await waitFor(() => expect(view.result.current.loaded).toBe(true));
        vi.setSystemTime(Date.now() + 25 * 60_000);
        view.rerender({ token: jwt("a", 2) });
        expect(loadProjectStatusActions).toHaveBeenCalledTimes(1);
    });
});
