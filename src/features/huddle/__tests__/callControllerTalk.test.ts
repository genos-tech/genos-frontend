import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { chooseDevice, enter, leave, startTalking, stopTalking } from "../callController";
import { callState, resetCallState } from "../callStore";
import { fetchLiveHuddles, requestJoin } from "../huddleApi";
import { createHuddleRoom, DeviceFailed, type RoomEvents } from "../huddleRoom";
import { resetLiveHuddles } from "../liveHuddles";
import { huddlePrefs } from "../prefs";

vi.mock("../huddleRoom", () => ({
    createHuddleRoom: vi.fn(),
    DeviceFailed: class extends Error {
        constructor(readonly trouble: string) {
            super(trouble);
        }
    },
}));
vi.mock("../huddleApi", async (original) => ({
    ...(await original<typeof import("../huddleApi")>()),
    fetchLiveHuddles: vi.fn(),
    requestJoin: vi.fn(),
}));

let micOn = false;
let events: RoomEvents;
const room = {
    connect: vi.fn(async () => undefined),
    people: () => [{ id: "p-me", isMe: true, speaking: false, micOn, camera: null, screen: null }],
    setMicrophone: vi.fn(async () => undefined),
    setCamera: vi.fn(async () => undefined),
    talk: vi.fn(async (_on: boolean) => undefined),
    switchDevice: vi.fn(async () => undefined),
    canSend: () => false,
    send: vi.fn(),
    leave: vi.fn(),
};

beforeEach(async () => {
    localStorage.clear();
    vi.clearAllMocks();
    micOn = false;
    resetCallState();
    resetLiveHuddles();
    vi.mocked(createHuddleRoom).mockImplementation((given) => {
        events = given;
        return room as never;
    });
    vi.mocked(requestJoin).mockResolvedValue({
        huddle: { huddleId: "h1", channelId: "c1", participants: [] },
        participantId: "p-me",
        url: "wss://media",
        token: "t",
    });
    await enter("c1", "general", { microphone: false, camera: false });
});
afterEach(() => leave());

describe("hold to talk (MIP-3963)", () => {
    it("talks while held, and only then", () => {
        expect(startTalking()).toBe(true);
        stopTalking();
        stopTalking();
        expect(room.talk.mock.calls).toEqual([[true], [false]]);
    });

    it("has nothing to do with the microphone on", () => {
        micOn = true;
        events.onPeople();
        expect(startTalking()).toBe(false);
        expect(room.talk).not.toHaveBeenCalled();
    });

    it("comes back muted after a connection that broke while held", async () => {
        vi.mocked(fetchLiveHuddles).mockResolvedValue({
            huddles: [{ huddleId: "h1", channelId: "c1", participants: [] }],
            missed: [],
            dismissed: [],
            quiet: [],
            rings: [],
            canStart: true,
        });
        startTalking();
        events.onClosed("lost");
        stopTalking();
        await vi.waitFor(() => expect(callState().call?.phase).toBe("connected"));
        expect(room.connect).toHaveBeenCalledTimes(2);
        expect(room.setMicrophone).not.toHaveBeenCalled();
    });

    it("says why the microphone did not start", async () => {
        room.talk.mockRejectedValueOnce(new DeviceFailed("blocked"));
        startTalking();
        await vi.waitFor(() =>
            expect(callState().call?.problem).toEqual({ device: "microphone", trouble: "blocked" })
        );
    });
});

describe("devices mid-call (MIP-3962)", () => {
    it("switches the running call and keeps the choice", async () => {
        await chooseDevice("audioinput", "desk");
        expect(room.switchDevice).toHaveBeenCalledWith("audioinput", "desk");
        expect(huddlePrefs().microphone).toBe("desk");
    });

    it("keeps the old choice when the device does not start", async () => {
        room.switchDevice.mockRejectedValueOnce(new DeviceFailed("busy"));
        await chooseDevice("videoinput", "cam");
        expect(huddlePrefs().camera).toBe("");
        expect(callState().call?.problem).toEqual({ device: "camera", trouble: "busy" });
    });
});
