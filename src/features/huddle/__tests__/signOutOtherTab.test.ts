import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { enter } from "../callController";
import { callState, resetCallState } from "../callStore";
import { joinHuddle } from "../huddle";
import { fetchLiveHuddles, requestJoin } from "../huddleApi";
import { createHuddleRoom } from "../huddleRoom";
import { resetLiveHuddles } from "../liveHuddles";
import type { LiveHuddle } from "../types";
import { useHuddles } from "../useHuddles";

const listed = (huddles: LiveHuddle[]) => ({
    huddles,
    missed: [],
    dismissed: [],
    quiet: [],
    rings: [],
    canStart: true,
});

vi.mock("../huddleRoom", () => ({
    createHuddleRoom: vi.fn(),
    DeviceFailed: class extends Error {},
}));
vi.mock("../huddleApi", async (original) => ({
    ...(await original<typeof import("../huddleApi")>()),
    fetchLiveHuddles: vi.fn(),
    requestJoin: vi.fn(),
}));
vi.mock("../HuddleCall", () => ({ HuddleCall: () => null }));
vi.mock("../../admin/services/getMyProfile", () => ({
    getMyProfile: vi.fn().mockResolvedValue({ isDemo: false }),
}));

/** As this tab hears of it when another tab of the browser writes to its storage. */
const otherTabWrites = (key: string, newValue: string | null) =>
    window.dispatchEvent(new StorageEvent("storage", { key, newValue }));

const dropped = vi.fn();
const inACall = async () => {
    const tab = renderHook(({ teamId }) => useHuddles("t", "me", teamId, false), {
        initialProps: { teamId: "team-1" },
    });
    await joinHuddle("c1", "general");
    // Its "Start" button.
    await enter("c1", "general", { microphone: true, camera: false });
    expect(callState().call?.phase).toBe("connected");
    return tab;
};

beforeEach(() => {
    dropped.mockClear();
    resetCallState();
    resetLiveHuddles();
    vi.mocked(fetchLiveHuddles).mockReset().mockResolvedValue(listed([]));
    vi.mocked(requestJoin)
        .mockReset()
        .mockResolvedValue({
            huddle: {
                huddleId: "h1",
                channelId: "c1",
                maxParticipants: 25,
                participants: [{ id: "p-me", userId: "me" }],
            },
            participantId: "p-me",
            url: "wss://media",
            token: "secret",
        });
    vi.mocked(createHuddleRoom).mockReturnValue({
        connect: vi.fn(async () => undefined),
        setMicrophone: vi.fn(async () => undefined),
        setCamera: vi.fn(async () => undefined),
        setScreen: vi.fn(async () => undefined),
        matchBackground: vi.fn(async () => undefined),
        startSound: vi.fn(async () => undefined),
        talk: vi.fn(async () => undefined),
        microphoneTrack: () => null,
        switchDevice: vi.fn(async () => undefined),
        canSend: () => false,
        send: vi.fn(async () => undefined),
        people: () => [],
        leave: dropped,
    });
});
afterEach(cleanup);

describe("a sign-out in another tab (MIP-3658)", () => {
    it("ends the call here, and only drops this browser's own connection", async () => {
        await inACall();
        otherTabWrites("isSigningIn", "");
        expect(callState().call).toBeNull();
        expect(dropped).toHaveBeenCalledTimes(1);
        // Joining is all that was ever asked of the server: a call on another device goes on.
        expect(requestJoin).toHaveBeenCalledTimes(1);
    });

    it("keeps the call through a team switch here and other writes of other tabs", async () => {
        const tab = await inACall();
        tab.rerender({ teamId: "team-2" });
        otherTabWrites("isSigningIn", "yes");
        otherTabWrites("teamId", "team-2");
        otherTabWrites("userName", "");
        expect(callState().call?.phase).toBe("connected");
        expect(dropped).not.toHaveBeenCalled();
    });
});
