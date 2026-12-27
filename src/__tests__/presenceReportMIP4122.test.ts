// What the page tells the server about itself, so that the iPhone is quiet for what this page shows
// (MIP-4122). The server reads it in `PresenceHeartbeatView` (genos-api).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { sendPresenceHeartbeat } from "../services/notifications/notificationApi";

const post = vi.hoisted(() => vi.fn());
vi.mock("../services/api", () => ({ authApi: () => ({ post }) }));

/** The touch points and the main pointer that each device reports. */
const device = (maxTouchPoints: number | undefined, coarse: boolean) => {
    Object.defineProperty(navigator, "maxTouchPoints", {
        configurable: true,
        value: maxTouchPoints,
    });
    vi.stubGlobal("matchMedia", (query: string) => ({
        matches: query === "(pointer: coarse)" && coarse,
    }));
};

const said = async (teamId?: string) => {
    await sendPresenceHeartbeat("token-1", "channel:c-1", teamId);
    return post.mock.calls.at(-1)?.[1];
};

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, "maxTouchPoints");
});

describe("the presence report", () => {
    it.each([
        ["Safari on a Mac, a browser on Linux", 0, false, true],
        ["an iPad", 5, true, false],
        ["an iPad with a trackpad", 5, false, false],
        ["an Android tablet with a mouse", 5, false, false],
        // Its name says Windows, so the server knows it anyway.
        ["a Windows laptop with a touch screen", 10, false, false],
        ["a browser that does not count touch points", undefined, false, false],
        ["a phone whose browser hides its touch points", 0, true, false],
    ])("%s", async (_name, points, coarse, computer) => {
        device(points, coarse);
        expect((await said("team-1")).computer).toBe(computer);
    });

    it("names the open team, and nothing before one is open", async () => {
        device(0, false);
        expect(await said("team-1")).toMatchObject({
            surface: "channel:c-1",
            team_id: "team-1",
            all_teams: true,
        });
        expect(await said()).not.toHaveProperty("team_id");
    });
});
