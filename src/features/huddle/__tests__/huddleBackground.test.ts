/** My background in a call (MIP-3897, MIP-3956): with one chosen, the room is never sent. */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createBackground, switchBackground } from "../background";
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
vi.mock("../background", () => ({
    createBackground: vi.fn((choice: string) => ({ choice })),
    switchBackground: vi.fn(async () => undefined),
}));
const can = vi.hoisted(() => ({ blur: true }));
vi.mock("../browserKind", () => ({ canBlur: () => can.blur }));

const makeTrack = () => {
    let processor: unknown;
    const track = {
        stop: vi.fn(),
        isUpstreamPaused: false,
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
        saveHuddlePrefs({ background: "blur" });
        await room.setCamera(true);
        expect(sent).toEqual([{ blurred: true }]);
    });

    it("leaves the picture alone when blur is off, and fetches nothing for it", async () => {
        await room.setCamera(true);
        expect(sent).toEqual([{ blurred: false }]);
        expect(createBackground).not.toHaveBeenCalled();
    });

    it("does not blur where the browser cannot", async () => {
        can.blur = false;
        saveHuddlePrefs({ background: "blur" });
        await room.setCamera(true);
        expect(sent).toEqual([{ blurred: false }]);
    });

    it("sends nothing when the blur does not start", async () => {
        saveHuddlePrefs({ background: "blur" });
        track.setProcessor.mockRejectedValue(new Error("no model"));
        await expect(room.setCamera(true)).rejects.toMatchObject({ trouble: "background" });
        expect(sent).toEqual([]);
        expect(track.stop).toHaveBeenCalled();
    });

    it("left while the blur starts: the camera is let go, quietly", async () => {
        saveHuddlePrefs({ background: "blur" });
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
        saveHuddlePrefs({ background: "blur" });
        const old = track;
        track = makeTrack();
        await room.setCamera(true);
        expect(me.unpublishTrack).toHaveBeenCalledWith(old);
        expect(me.setCameraEnabled).not.toHaveBeenCalledWith(true);
        expect(sent.at(-1)).toEqual({ blurred: true });
    });
});

describe("background switched during a call", () => {
    it("is put on the camera that runs, and taken off again", async () => {
        await room.setCamera(true);
        saveHuddlePrefs({ background: "blur" });
        await room.matchBackground();
        expect(track.setProcessor).toHaveBeenCalledTimes(1);
        await room.matchBackground();
        expect(track.setProcessor).toHaveBeenCalledTimes(1);
        saveHuddlePrefs({ background: "none" });
        await room.matchBackground();
        expect(track.stopProcessor).toHaveBeenCalled();
    });

    it("does nothing with the camera off or never opened", async () => {
        saveHuddlePrefs({ background: "blur" });
        await room.matchBackground();
        saveHuddlePrefs({ background: "none" });
        await room.setCamera(true);
        await room.setCamera(false);
        saveHuddlePrefs({ background: "blur" });
        await room.matchBackground();
        expect(track.setProcessor).not.toHaveBeenCalled();
    });

    it("turns the camera off when the blur does not start", async () => {
        await room.setCamera(true);
        saveHuddlePrefs({ background: "blur" });
        track.setProcessor.mockRejectedValue(new Error("no model"));
        await expect(room.matchBackground()).rejects.toMatchObject({ trouble: "background" });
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
        saveHuddlePrefs({ background: "blur" });
        const fail = failLater();
        const done = room.setCamera(true);
        await vi.waitFor(() => expect(track.setProcessor).toHaveBeenCalled());
        saveHuddlePrefs({ background: "none" });
        fail();
        await done;
        expect(sent).toEqual([{ blurred: false }]);
    });

    it("in a running call: the camera stays on", async () => {
        await room.setCamera(true);
        saveHuddlePrefs({ background: "blur" });
        const fail = failLater();
        const done = room.matchBackground();
        await vi.waitFor(() => expect(track.setProcessor).toHaveBeenCalled());
        saveHuddlePrefs({ background: "none" });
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
        saveHuddlePrefs({ background: "blur" });
        const load = track.setProcessor.getMockImplementation()!;
        track.setProcessor.mockImplementationOnce(async (next: unknown) => {
            await new Promise<void>((resolve, reject) => ((ready = resolve), (fail = reject)));
            await load(next);
        });
        const done = room.matchBackground();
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
        const failed = expect(done).rejects.toMatchObject({ trouble: "background" });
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

describe("a background picture", () => {
    it("is behind me before the picture is sent", async () => {
        saveHuddlePrefs({ background: "hills" });
        await room.setCamera(true);
        expect(createBackground).toHaveBeenCalledWith("hills");
        expect(sent).toEqual([{ blurred: true }]);
    });

    it("sends nothing when it does not start", async () => {
        saveHuddlePrefs({ background: "hills" });
        track.setProcessor.mockRejectedValue(new Error("no picture"));
        await expect(room.setCamera(true)).rejects.toMatchObject({ trouble: "background" });
        expect(sent).toEqual([]);
    });

    it("chosen while another loads for a new camera: that one is put on instead", async () => {
        saveHuddlePrefs({ background: "hills" });
        let fail: (error: Error) => void = () => undefined;
        track.setProcessor.mockImplementationOnce(
            () => new Promise((_, reject) => (fail = reject))
        );
        const done = room.setCamera(true);
        await vi.waitFor(() => expect(track.setProcessor).toHaveBeenCalled());
        saveHuddlePrefs({ background: "window" });
        fail(new Error("no picture"));
        await done;
        expect(createBackground).toHaveBeenLastCalledWith("window");
        expect(sent).toEqual([{ blurred: true }]);
    });

    it.each([
        ["blur", "hills"],
        ["hills", "window"],
        ["window", "blur"],
    ] as const)("%s to %s changes what runs, with no clear picture between", async (from, to) => {
        saveHuddlePrefs({ background: from });
        await room.setCamera(true);
        saveHuddlePrefs({ background: to });
        await room.matchBackground();
        expect(switchBackground).toHaveBeenCalledWith(track.getProcessor(), to);
        expect(track.setProcessor).toHaveBeenCalledTimes(1);
        expect(track.stopProcessor).not.toHaveBeenCalled();
        await room.matchBackground();
        expect(switchBackground).toHaveBeenCalledTimes(1);
    });

    it("a change that does not start turns the camera off, and opens it anew after", async () => {
        saveHuddlePrefs({ background: "blur" });
        await room.setCamera(true);
        saveHuddlePrefs({ background: "hills" });
        vi.mocked(switchBackground).mockRejectedValueOnce(new Error("no picture"));
        await expect(room.matchBackground()).rejects.toMatchObject({ trouble: "background" });
        expect(me.setCameraEnabled).toHaveBeenLastCalledWith(false);
        saveHuddlePrefs({ background: "blur" });
        const old = track;
        track = makeTrack();
        await room.setCamera(true);
        expect(me.unpublishTrack).toHaveBeenCalledWith(old);
        expect(sent.at(-1)).toEqual({ blurred: true });
    });

    it("chosen with the camera off: the camera is opened anew with it", async () => {
        saveHuddlePrefs({ background: "blur" });
        await room.setCamera(true);
        await room.setCamera(false);
        saveHuddlePrefs({ background: "shapes" });
        const old = track;
        track = makeTrack();
        await room.setCamera(true);
        expect(me.unpublishTrack).toHaveBeenCalledWith(old);
        expect(createBackground).toHaveBeenLastCalledWith("shapes");
    });

    it("switched off after one that did not load: the camera's own picture comes back", async () => {
        await room.setCamera(true);
        saveHuddlePrefs({ background: "hills" });
        let fail: (error: Error) => void = () => undefined;
        track.setProcessor.mockImplementationOnce(
            () => new Promise((_, reject) => (fail = reject))
        );
        const first = room.matchBackground();
        await vi.waitFor(() => expect(track.setProcessor).toHaveBeenCalled());
        saveHuddlePrefs({ background: "window" });
        fail(new Error("no picture"));
        await first;
        expect(track.resumeUpstream).not.toHaveBeenCalled();
        saveHuddlePrefs({ background: "none" });
        await room.matchBackground();
        expect(track.resumeUpstream).toHaveBeenCalled();
    });

    it("a camera left holding its picture is opened anew, not switched back on", async () => {
        await room.setCamera(true);
        saveHuddlePrefs({ background: "hills" });
        let fail: (error: Error) => void = () => undefined;
        track.setProcessor.mockImplementationOnce(
            () => new Promise((_, reject) => (fail = reject))
        );
        const loading = room.matchBackground();
        await vi.waitFor(() => expect(track.setProcessor).toHaveBeenCalled());
        await room.setCamera(false);
        fail(new Error("stopped"));
        await loading;
        saveHuddlePrefs({ background: "none" });
        track.isUpstreamPaused = true;
        const old = track;
        track = makeTrack();
        await room.setCamera(true);
        expect(me.unpublishTrack).toHaveBeenCalledWith(old);
        expect(sent).toHaveLength(2);
    });
});
