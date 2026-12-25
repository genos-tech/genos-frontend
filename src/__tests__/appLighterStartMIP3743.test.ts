import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { activityChannel, inboxChannel } from "../db/workers/channels";
import { requestTeamRoster } from "../features/admin/services/requestTeamRoster";
import { enterWebPart, type WebPartView } from "../features/webPart/webPart";
import { channelService } from "../services/channel/channelService";
import { loadInitialData } from "../services/loadInitialData";
import { refreshAllData } from "../services/refreshAllData";

// MIP-3743: a screen of the phone app shows no inbox and no activity, and keeps nothing from the
// last time: what it does not show is not read while it starts.

vi.mock("../db/workers/channels", () => ({
    activityChannel: { request: vi.fn(async () => {}) },
    inboxChannel: { request: vi.fn(async () => {}) },
    tasksChannel: { request: vi.fn(async () => {}) },
    usersChannel: { request: vi.fn(async () => {}) },
}));
vi.mock("../features/admin/services/requestTeamRoster", () => ({
    requestTeamRoster: vi.fn(async () => {}),
}));
vi.mock("../services/channel/channelService", () => ({
    channelService: {
        refreshChannels: vi.fn(async () => {}),
        getSnapshot: () => ({ hydrated: true }),
        subscribe: () => () => {},
    },
}));

const myself = { userId: "u1", userName: "Sam", teamId: "t1", teamName: "One" } as never;
const refresh = () =>
    refreshAllData({
        accessToken: "token",
        currentProjectId: null,
        myself,
        onIDBRefreshed: () => {},
    });

beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
});
afterEach(() => {
    delete window.ReactNativeWebView;
});

describe("the refresh at the start", () => {
    it("reads inbox and activity in a browser", async () => {
        await refresh();
        expect(inboxChannel.request).toHaveBeenCalledTimes(1);
        expect(activityChannel.request).toHaveBeenCalledTimes(1);
        expect(requestTeamRoster).toHaveBeenCalledTimes(1);
    });

    it("leaves them out in a screen of the phone app", async () => {
        window.ReactNativeWebView = { postMessage: () => {} };
        enterWebPart("screen");
        await refresh();
        expect(inboxChannel.request).not.toHaveBeenCalled();
        expect(activityChannel.request).not.toHaveBeenCalled();
        expect(requestTeamRoster).toHaveBeenCalledTimes(1);
        // The chats are listed once the screen is drawn, not as part of its start.
        expect(channelService.refreshChannels).not.toHaveBeenCalled();
    });
});

describe("the spinner before the first refresh has come", () => {
    const shownAtOnce = async (view: WebPartView | null) => {
        if (view) {
            window.ReactNativeWebView = { postMessage: () => {} };
            enterWebPart(view);
        }
        const setIsLoading = vi.fn();
        const { unmount } = renderHook(() =>
            loadInitialData(myself, "token", setIsLoading, () => {}, false)
        );
        await new Promise((resolve) => setTimeout(resolve, 20));
        unmount();
        return setIsLoading.mock.calls.length > 0;
    };

    it.each(["screen", "description"] as const)("goes at once for a %s", async (view) => {
        expect(await shownAtOnce(view)).toBe(true);
    });

    it.each(["board", "project", "dashboard"] as const)(
        "stays for a %s, which would show an empty list first",
        async (view) => {
            expect(await shownAtOnce(view)).toBe(false);
        }
    );

    it("stays in a browser", async () => {
        expect(await shownAtOnce(null)).toBe(false);
    });
});
