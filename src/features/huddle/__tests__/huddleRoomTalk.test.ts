import { beforeEach, describe, expect, it, vi } from "vitest";

import { createHuddleRoom, type HuddleRoom } from "../huddleRoom";

const me = vi.hoisted(() => ({
    identity: "p-me",
    isLocal: true,
    permissions: { canPublishData: true },
    getTrackPublication: vi.fn(),
    createTracks: vi.fn(),
    publishTrack: vi.fn(),
    setMicrophoneEnabled: vi.fn(),
    publishData: vi.fn(),
}));
const made = vi.hoisted(() => ({
    handlers: new Map<string, ((...args: unknown[]) => void)[]>(),
    switched: vi.fn(),
}));
vi.mock("livekit-client", async (original) => ({
    ...(await original<typeof import("livekit-client")>()),
    Room: class {
        localParticipant = me;
        remoteParticipants = new Map();
        on = (event: string, handler: (...args: unknown[]) => void) => {
            made.handlers.set(event, [...(made.handlers.get(event) ?? []), handler]);
        };
        switchActiveDevice = made.switched;
        connect = vi.fn();
        disconnect = vi.fn();
    },
}));

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const heard: [string, Uint8Array][] = [];
let room: HuddleRoom;
let muted: boolean;
let track: { stop: () => void; mute: () => Promise<void> };
/** The browser gives the microphone when `give()` is called, as after a prompt. */
let give: () => void;
/** Whether what was sent was muted at that moment. */
let sentMuted: boolean | null;

beforeEach(() => {
    vi.clearAllMocks();
    made.handlers.clear();
    heard.length = 0;
    muted = false;
    sentMuted = null;
    track = { stop: vi.fn(), mute: vi.fn(async () => void (muted = true)) };
    me.getTrackPublication.mockReturnValue(undefined);
    me.createTracks.mockImplementation(
        () => new Promise((resolve) => (give = () => resolve([track])))
    );
    me.publishTrack.mockImplementation(async () => {
        sentMuted = muted;
    });
    me.setMicrophoneEnabled.mockResolvedValue(undefined);
    me.publishData.mockResolvedValue(undefined);
    made.switched.mockResolvedValue(true);
    const nothing = () => undefined;
    room = createHuddleRoom({
        onPeople: nothing,
        onReconnecting: nothing,
        onReconnected: nothing,
        onClosed: nothing,
        onSoundBlocked: nothing,
        onMessage: (from, data) => heard.push([from, data]),
    });
});

describe("hold to talk (MIP-3963)", () => {
    it("opens the first microphone and sends it", async () => {
        const done = room.talk(true);
        await settle();
        give();
        await done;
        expect(sentMuted).toBe(false);
        expect(muted).toBe(false);
    });

    it("let go before the browser gave the microphone: it is sent muted", async () => {
        const on = room.talk(true);
        await settle();
        const off = room.talk(false);
        give();
        await Promise.all([on, off]);
        expect(sentMuted).toBe(true);
        expect(me.setMicrophoneEnabled).not.toHaveBeenCalledWith(true);
    });

    it("let go while it is being sent: muted at once", async () => {
        me.publishTrack.mockReturnValue(new Promise(() => undefined));
        void room.talk(true);
        await settle();
        give();
        await settle();
        expect(muted).toBe(false);
        void room.talk(false);
        await settle();
        expect(muted).toBe(true);
    });

    it("an open microphone is unmuted and muted again, ending muted", async () => {
        me.getTrackPublication.mockReturnValue({});
        await Promise.all([room.talk(true), room.talk(false)]);
        expect(me.setMicrophoneEnabled.mock.calls.at(-1)).toEqual([false]);
    });

    it("given after the call was left: let go, and not sent", async () => {
        const done = room.talk(true);
        await settle();
        room.leave();
        give();
        await done;
        expect(track.stop).toHaveBeenCalled();
        expect(me.publishTrack).not.toHaveBeenCalled();
    });
});

describe("devices and data messages", () => {
    it.each([
        ["audioinput", "", "default"],
        ["videoinput", "cam-2", "cam-2"],
        ["audiooutput", "", ""],
    ] as const)("switches %s", async (kind, chosen, given) => {
        await room.switchDevice(kind, chosen);
        expect(made.switched).toHaveBeenCalledWith(kind, given, false);
    });

    it("sends to the call, or to one person", async () => {
        const data = new Uint8Array([1]);
        await room.send(data);
        await room.send(data, "p-ann");
        expect(me.publishData.mock.calls).toEqual([
            [data, { reliable: true, topic: "genos" }],
            [data, { reliable: true, topic: "genos", destinationIdentities: ["p-ann"] }],
        ]);
    });

    it("hears only this app's messages from somebody in the call", () => {
        const data = new Uint8Array([1]);
        const receive = (...args: unknown[]) =>
            made.handlers.get("dataReceived")?.forEach((handler) => handler(...args));
        receive(data, { identity: "p-ann" }, undefined, "genos");
        receive(data, { identity: "p-ann" }, undefined, "other");
        receive(data, undefined, undefined, "genos");
        expect(heard).toEqual([["p-ann", data]]);
    });
});
