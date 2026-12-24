import { beforeEach, describe, expect, it, vi } from "vitest";

import { createHuddleRoom, type HuddleRoom } from "../huddleRoom";

type FakeTrack = { stop: ReturnType<typeof vi.fn> };
const me = vi.hoisted(() => ({
    identity: "p-me",
    isLocal: true,
    getTrackPublication: vi.fn(),
    createTracks: vi.fn(),
    createScreenTracks: vi.fn(),
    publishTrack: vi.fn(),
    setCameraEnabled: vi.fn(),
    setScreenShareEnabled: vi.fn(),
}));
vi.mock("livekit-client", async (original) => ({
    ...(await original<typeof import("livekit-client")>()),
    Room: class {
        localParticipant = me;
        remoteParticipants = new Map();
        on = vi.fn();
        connect = vi.fn();
        disconnect = vi.fn();
    },
}));

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
let room: HuddleRoom;
let track: FakeTrack;
/** The browser gives the picture when `give()` is called, as after a prompt. */
let give: () => void;

beforeEach(() => {
    vi.clearAllMocks();
    track = { stop: vi.fn() };
    const asked = () => new Promise((resolve) => (give = () => resolve([track])));
    me.getTrackPublication.mockReturnValue(undefined);
    me.createTracks.mockImplementation(asked);
    me.createScreenTracks.mockImplementation(asked);
    me.publishTrack.mockResolvedValue({});
    me.setCameraEnabled.mockResolvedValue(undefined);
    me.setScreenShareEnabled.mockResolvedValue(undefined);
    const nothing = () => undefined;
    room = createHuddleRoom({
        onPeople: nothing,
        onReconnecting: nothing,
        onReconnected: nothing,
        onClosed: nothing,
        onSoundBlocked: nothing,
    });
});

describe.each(["setCamera", "setScreen"] as const)("%s", (set) => {
    it("is sent once the browser gives it", async () => {
        const done = room[set](true);
        give();
        await done;
        expect(me.publishTrack).toHaveBeenCalledWith(track);
        expect(track.stop).not.toHaveBeenCalled();
    });

    it("given after the call was left: let go at once, and not sent", async () => {
        const done = room[set](true);
        room.leave();
        give();
        await done;
        expect(track.stop).toHaveBeenCalled();
        expect(me.publishTrack).not.toHaveBeenCalled();
    });

    it("left while it is being sent: let go at once", async () => {
        me.publishTrack.mockReturnValue(new Promise(() => undefined));
        void room[set](true);
        give();
        await settle();
        room.leave();
        expect(track.stop).toHaveBeenCalled();
    });

    it("could not be sent: let go, and the caller hears of it", async () => {
        me.publishTrack.mockRejectedValue(new Error("no"));
        const done = room[set](true);
        give();
        await expect(done).rejects.toMatchObject({ name: "DeviceFailed" });
        expect(track.stop).toHaveBeenCalled();
    });

    it("clicked twice: the browser is asked once", async () => {
        const both = Promise.all([room[set](true), room[set](true)]);
        give();
        await both;
        expect(me.publishTrack).toHaveBeenCalledTimes(1);
    });

    it("turned off while it starts: off in the end", async () => {
        const off = { setCamera: me.setCameraEnabled, setScreen: me.setScreenShareEnabled }[set];
        const on = room[set](true);
        const done = room[set](false);
        await settle();
        expect(off).not.toHaveBeenCalled();
        give();
        await Promise.all([on, done]);
        expect(off.mock.calls[0][0]).toBe(false);
    });
});
