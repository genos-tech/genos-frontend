/** Blur my background in a call (MIP-3897): with blur on, no picture is sent unblurred. */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createBlur } from "../blur";
import { createHuddleRoom, type HuddleRoom } from "../huddleRoom";
import { saveHuddlePrefs } from "../prefs";

const sent = vi.hoisted(() => [] as { blurred: boolean }[]);
const me = vi.hoisted(() => ({
    identity: "p-me",
    isLocal: true,
    getTrackPublication: vi.fn(),
    createTracks: vi.fn(),
    publishTrack: vi.fn(),
    unpublishTrack: vi.fn(),
    setCameraEnabled: vi.fn(),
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
vi.mock("../blur", () => ({ createBlur: vi.fn(() => ({ name: "blur" })) }));
const can = vi.hoisted(() => ({ blur: true }));
vi.mock("../browserKind", () => ({ canBlur: () => can.blur }));

const makeTrack = () => {
    let processor: unknown;
    const track = {
        stop: vi.fn(),
        getProcessor: () => processor,
        setProcessor: vi.fn(async (next: unknown) => {
            processor = next;
        }),
        stopProcessor: vi.fn(async () => {
            processor = undefined;
        }),
        pauseUpstream: vi.fn(async () => undefined),
        resumeUpstream: vi.fn(async () => undefined),
    };
    return track;
};
let track: ReturnType<typeof makeTrack>;
let publication: { videoTrack: typeof track; track: typeof track; isMuted: boolean } | undefined;
let room: HuddleRoom;

beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sent.length = 0;
    can.blur = true;
    publication = undefined;
    track = makeTrack();
    me.getTrackPublication.mockImplementation(() => publication);
    me.createTracks.mockImplementation(async () => [track]);
    me.publishTrack.mockImplementation(async (given: typeof track) => {
        sent.push({ blurred: Boolean(given.getProcessor()) });
        publication = { videoTrack: given, track: given, isMuted: false };
    });
    me.unpublishTrack.mockImplementation(async () => {
        publication = undefined;
    });
    me.setCameraEnabled.mockImplementation(async (on: boolean) => {
        if (publication) publication.isMuted = !on;
    });
    const nothing = () => undefined;
    room = createHuddleRoom({
        onPeople: nothing,
        onReconnecting: nothing,
        onReconnected: nothing,
        onClosed: nothing,
        onSoundBlocked: nothing,
    });
});

describe("turning the camera on", () => {
    it("blurs before the picture is sent", async () => {
        saveHuddlePrefs({ blur: true });
        await room.setCamera(true);
        expect(sent).toEqual([{ blurred: true }]);
    });

    it("leaves the picture alone when blur is off, and fetches nothing for it", async () => {
        await room.setCamera(true);
        expect(sent).toEqual([{ blurred: false }]);
        expect(createBlur).not.toHaveBeenCalled();
    });

    it("does not blur where the browser cannot", async () => {
        can.blur = false;
        saveHuddlePrefs({ blur: true });
        await room.setCamera(true);
        expect(sent).toEqual([{ blurred: false }]);
    });

    it("sends nothing when the blur does not start", async () => {
        saveHuddlePrefs({ blur: true });
        track.setProcessor.mockRejectedValue(new Error("no model"));
        await expect(room.setCamera(true)).rejects.toMatchObject({ trouble: "blur" });
        expect(sent).toEqual([]);
        expect(track.stop).toHaveBeenCalled();
    });

    it("left while the blur starts: the camera is let go, quietly", async () => {
        saveHuddlePrefs({ blur: true });
        let fail: (error: Error) => void = () => undefined;
        track.setProcessor.mockReturnValue(new Promise((_, reject) => (fail = reject)));
        const done = room.setCamera(true);
        await vi.waitFor(() => expect(track.setProcessor).toHaveBeenCalled());
        room.leave();
        expect(track.stop).toHaveBeenCalled();
        fail(new Error("stopped"));
        await done;
        expect(sent).toEqual([]);
    });

    it("a camera turned off before blur was chosen is opened anew, not switched back on", async () => {
        await room.setCamera(true);
        await room.setCamera(false);
        saveHuddlePrefs({ blur: true });
        const old = track;
        track = makeTrack();
        await room.setCamera(true);
        expect(me.unpublishTrack).toHaveBeenCalledWith(old);
        expect(me.setCameraEnabled).not.toHaveBeenCalledWith(true);
        expect(sent.at(-1)).toEqual({ blurred: true });
    });
});

describe("blur switched during a call", () => {
    it("is put on the camera that runs, and taken off again", async () => {
        await room.setCamera(true);
        saveHuddlePrefs({ blur: true });
        await room.matchBlur();
        expect(track.setProcessor).toHaveBeenCalledTimes(1);
        await room.matchBlur();
        expect(track.setProcessor).toHaveBeenCalledTimes(1);
        saveHuddlePrefs({ blur: false });
        await room.matchBlur();
        expect(track.stopProcessor).toHaveBeenCalled();
    });

    it("does nothing with the camera off or never opened", async () => {
        saveHuddlePrefs({ blur: true });
        await room.matchBlur();
        saveHuddlePrefs({ blur: false });
        await room.setCamera(true);
        await room.setCamera(false);
        saveHuddlePrefs({ blur: true });
        await room.matchBlur();
        expect(track.setProcessor).not.toHaveBeenCalled();
    });

    it("turns the camera off when the blur does not start", async () => {
        await room.setCamera(true);
        saveHuddlePrefs({ blur: true });
        track.setProcessor.mockRejectedValue(new Error("no model"));
        await expect(room.matchBlur()).rejects.toMatchObject({ trouble: "blur" });
        expect(me.setCameraEnabled).toHaveBeenLastCalledWith(false);
    });
});

describe("blur switched off again while it starts", () => {
    const failLater = () => {
        let fail: (error: Error) => void = () => undefined;
        track.setProcessor.mockReturnValue(new Promise((_, reject) => (fail = reject)));
        return () => fail(new Error("no model"));
    };

    it("on the way on: the camera comes on as asked", async () => {
        saveHuddlePrefs({ blur: true });
        const fail = failLater();
        const done = room.setCamera(true);
        await vi.waitFor(() => expect(track.setProcessor).toHaveBeenCalled());
        saveHuddlePrefs({ blur: false });
        fail();
        await done;
        expect(sent).toEqual([{ blurred: false }]);
    });

    it("in a running call: the camera stays on", async () => {
        await room.setCamera(true);
        saveHuddlePrefs({ blur: true });
        const fail = failLater();
        const done = room.matchBlur();
        await vi.waitFor(() => expect(track.setProcessor).toHaveBeenCalled());
        saveHuddlePrefs({ blur: false });
        fail();
        await done;
        expect(me.setCameraEnabled).not.toHaveBeenCalledWith(false);
        expect(track.resumeUpstream).toHaveBeenCalled();
    });
});

describe("while the blur loads in a running call", () => {
    const slow = async () => {
        let ready: () => void = () => undefined;
        let fail: (error: Error) => void = () => undefined;
        await room.setCamera(true);
        saveHuddlePrefs({ blur: true });
        const load = track.setProcessor.getMockImplementation()!;
        track.setProcessor.mockImplementationOnce(async (next: unknown) => {
            await new Promise<void>((resolve, reject) => ((ready = resolve), (fail = reject)));
            await load(next);
        });
        const done = room.matchBlur();
        await vi.waitFor(() => expect(track.setProcessor).toHaveBeenCalled());
        return { done, ready: () => ready(), fail: () => fail(new Error("stopped")) };
    };

    it("sends no picture until it is blurred", async () => {
        const { done, ready } = await slow();
        expect(track.pauseUpstream).toHaveBeenCalled();
        expect(track.resumeUpstream).not.toHaveBeenCalled();
        ready();
        await done;
        expect(track.resumeUpstream).toHaveBeenCalled();
    });

    it("does not resume the clear picture when it does not start", async () => {
        const { done, fail } = await slow();
        const failed = expect(done).rejects.toMatchObject({ trouble: "blur" });
        fail();
        await failed;
        expect(track.resumeUpstream).not.toHaveBeenCalled();
    });

    it("turned off and on again meanwhile: the same camera, once the blur is there", async () => {
        const { done, ready } = await slow();
        await room.setCamera(false);
        const again = room.setCamera(true);
        ready();
        await Promise.all([done, again]);
        expect(me.unpublishTrack).not.toHaveBeenCalled();
        expect(publication).toMatchObject({ isMuted: false });
    });

    it("turned off meanwhile: a blur that then fails says nothing", async () => {
        const { done, fail } = await slow();
        await room.setCamera(false);
        fail();
        await expect(done).resolves.toBeUndefined();
    });
});
