import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { leaveHuddle } from "../huddle";
import { refreshLiveHuddles, setHuddleSession } from "../liveHuddles";
import { useHuddles } from "../useHuddles";

vi.mock("../huddle", () => ({ leaveHuddle: vi.fn() }));
vi.mock("../liveHuddles", () => ({ refreshLiveHuddles: vi.fn(), setHuddleSession: vi.fn() }));

type Who = Parameters<typeof useHuddles>;
const show = (...first: Who) =>
    renderHook((props: Who) => useHuddles(...props), { initialProps: first });

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("useHuddles", () => {
    it("reads the live list on load and after a team switch, and keeps the call through both", () => {
        const { rerender } = show("t", "me", "team-1", false);
        expect(refreshLiveHuddles).toHaveBeenCalledTimes(1);
        rerender(["t", "me", "team-2", false]);
        expect(refreshLiveHuddles).toHaveBeenCalledTimes(2);
        rerender(["t-renewed", "me", "team-2", false]);
        expect(refreshLiveHuddles).toHaveBeenCalledTimes(2);
        expect(setHuddleSession).toHaveBeenLastCalledWith({
            accessToken: "t-renewed",
            userId: "me",
        });
        expect(leaveHuddle).not.toHaveBeenCalled();
    });

    it.each([
        ["signed out", [null, null, null, false]],
        ["replaced by another tab", ["t", "me", "team-1", true]],
    ] as [string, Who][])("%s: the call ends", (_name, next) => {
        const { rerender } = show("t", "me", "team-1", false);
        rerender(next);
        expect(leaveHuddle).toHaveBeenCalled();
    });

    it.each([
        ["emptied", ""],
        ["removed", null],
    ])("signed out in another tab, the sign-in flag %s: the call ends", (_name, newValue) => {
        show("t", "me", "team-1", false);
        window.dispatchEvent(new StorageEvent("storage", { key: "isSigningIn", newValue }));
        expect(leaveHuddle).toHaveBeenCalledTimes(1);
    });

    it("no longer listens to other tabs once the workspace is gone", () => {
        const { unmount } = show("t", "me", "team-1", false);
        unmount();
        vi.clearAllMocks();
        window.dispatchEvent(new StorageEvent("storage", { key: "isSigningIn", newValue: "" }));
        expect(leaveHuddle).not.toHaveBeenCalled();
    });

    it("the workspace goes away, as at sign-out: the call ends and the markers are forgotten", () => {
        const { unmount } = show("t", "me", "team-1", false);
        unmount();
        expect(leaveHuddle).toHaveBeenCalled();
        expect(setHuddleSession).toHaveBeenLastCalledWith(null);
    });
});
