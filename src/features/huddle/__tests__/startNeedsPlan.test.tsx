import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as webPart from "../../webPart/webPart";
import { callState, resetCallState } from "../callStore";
import { joinHuddle } from "../huddle";
import { fetchLiveHuddles } from "../huddleApi";
import { HuddlePlanDialog } from "../HuddlePlanDialog";
import { refreshLiveHuddles, resetLiveHuddles, setHuddleSession } from "../liveHuddles";
import { isStoppedByPlan } from "../needsPlan";
import type { LiveHuddle } from "../types";

const navigate = vi.fn();
vi.mock("react-router-dom", () => ({ useNavigate: () => navigate }));
vi.mock("../huddleApi", () => ({ fetchLiveHuddles: vi.fn() }));
vi.mock("../../admin/services/getMyProfile", () => ({
    getMyProfile: vi.fn().mockResolvedValue({ isDemo: false }),
}));
const join = vi.fn();
vi.mock("../callController", () => ({ join: (...args: unknown[]) => join(...args) }));
vi.mock("../HuddleCall", () => ({ HuddleCall: () => null }));

const running: LiveHuddle = {
    huddleId: "h1",
    channelId: "c1",
    participants: [{ id: "p1", userId: "ann" }],
};
const server = (canStart: boolean, huddles: LiveHuddle[] = []) =>
    vi.mocked(fetchLiveHuddles).mockResolvedValue({
        huddles,
        missed: [],
        dismissed: [],
        quiet: [],
        rings: [],
        canStart,
    });
const signIn = async (canStart: boolean, huddles: LiveHuddle[] = []) => {
    server(canStart, huddles);
    setHuddleSession({ accessToken: "t", userId: "me" });
    await refreshLiveHuddles();
};

beforeEach(() => {
    resetLiveHuddles();
    resetCallState();
    join.mockReset();
    navigate.mockReset();
});
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe("a plan that only joins", () => {
    it("gets the dialog in place of the window before a huddle", async () => {
        await signIn(false);
        await joinHuddle("c1", "general");
        expect(callState().needsPlan).toBe(true);
        expect(callState().joining).toBeNull();
        expect(callState().preview).toBeNull();
        expect(join).not.toHaveBeenCalled();
    });

    it("goes into a huddle that somebody is in", async () => {
        await signIn(false, [running]);
        await joinHuddle("c1", "general");
        expect(join).toHaveBeenCalledWith("c1", "general");
        expect(callState().needsPlan).toBe(false);
    });

    it("asks the server again first: the plan may have changed", async () => {
        await signIn(false);
        server(true);
        await joinHuddle("c1", "general");
        expect(join).toHaveBeenCalled();
        expect(callState().needsPlan).toBe(false);
    });

    it("stops nobody whose plan starts them", async () => {
        await signIn(true);
        expect(isStoppedByPlan("c1")).toBe(false);
        await joinHuddle("c1", "general");
        expect(join).toHaveBeenCalled();
    });
});

describe("the dialog", () => {
    const show = () =>
        render(
            <CssVarsProvider>
                <HuddlePlanDialog />
            </CssVarsProvider>
        );

    it("names the rule and leads to the plans", () => {
        show();
        expect(screen.getByText("Starting a huddle needs the Core plan or higher")).toBeTruthy();
        act(() => {
            fireEvent.click(screen.getByRole("button", { name: "See plans" }));
        });
        expect(navigate).toHaveBeenCalledWith("/workspace/plans");
        expect(callState().needsPlan).toBe(false);
    });

    it("sells nothing in the phone app", () => {
        vi.spyOn(webPart, "canBuyHere").mockReturnValue(false);
        show();
        expect(screen.queryByRole("button", { name: "See plans" })).toBeNull();
    });
});
