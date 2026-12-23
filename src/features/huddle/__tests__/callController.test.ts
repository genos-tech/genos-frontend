import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "../../../components/ui/feedback/toastStore";
import { ALONE_ENDS_MS, join, leave, rejoin, stayAlone, toggleDevice } from "../callController";
import { callState, resetCallState } from "../callStore";
import { fetchLiveHuddles, HuddleRefused, requestJoin } from "../huddleApi";
import { createHuddleRoom, DeviceFailed, type RoomEvents, type RoomPerson } from "../huddleRoom";
import { noteHuddle, noteHuddleEnded, resetLiveHuddles, setHuddleSession } from "../liveHuddles";
import type { JoinAnswer } from "../types";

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
vi.mock("../../admin/services/getMyProfile", () => ({
    getMyProfile: vi.fn().mockResolvedValue({ isDemo: false }),
}));

const ask = vi.mocked(requestJoin);
const list = vi.mocked(fetchLiveHuddles);

type FakeRoom = {
    events: RoomEvents;
    inRoom: RoomPerson[];
    connect: ReturnType<typeof vi.fn>;
    setMicrophone: ReturnType<typeof vi.fn>;
    setCamera: ReturnType<typeof vi.fn>;
    setScreen: ReturnType<typeof vi.fn>;
    leave: ReturnType<typeof vi.fn>;
};
let rooms: FakeRoom[] = [];
let connects: () => Promise<void> = async () => undefined;
const room = () => rooms[rooms.length - 1];
const place = (id: string, isMe = false): RoomPerson => ({
    id,
    isMe,
    speaking: false,
    micOn: false,
    camera: null,
    screen: null,
});
const answer = (channelId = "c1", huddleId = "h1"): JoinAnswer => ({
    huddle: {
        huddleId,
        channelId,
        maxParticipants: 25,
        participants: [
            { id: "p-me", userId: "me" },
            { id: "p-ann", userId: "ann" },
        ],
    },
    participantId: "p-me",
    url: "wss://media",
    token: "secret",
});
const call = () => callState().call;
const settle = () => vi.advanceTimersByTimeAsync(0);
const others = (...ids: string[]) => {
    room().inRoom = [...ids.map((id) => place(id)), place("p-me", true)];
    room().events.onPeople();
};

beforeEach(() => {
    vi.useFakeTimers();
    rooms = [];
    connects = async () => undefined;
    resetCallState();
    resetLiveHuddles();
    setHuddleSession({ accessToken: "t", userId: "me" });
    ask.mockReset().mockImplementation(async (_token, channelId) => answer(channelId));
    list.mockReset().mockResolvedValue([answer().huddle]);
    vi.mocked(createHuddleRoom).mockImplementation((events) => {
        const fake: FakeRoom & { people: () => RoomPerson[]; startSound: () => Promise<void> } = {
            events,
            inRoom: [place("p-ann"), place("p-me", true)],
            connect: vi.fn(() => connects()),
            setMicrophone: vi.fn(async (on: boolean) => {
                fake.inRoom = fake.inRoom.map((p) => (p.isMe ? { ...p, micOn: on } : p));
                events.onPeople();
            }),
            setCamera: vi.fn(async () => undefined),
            setScreen: vi.fn(async () => undefined),
            leave: vi.fn(),
            people: () => fake.inRoom,
            startSound: async () => undefined,
        };
        rooms.push(fake);
        return fake as never;
    });
    vi.spyOn(toast, "neutral").mockReturnValue("");
    vi.spyOn(toast, "error").mockReturnValue("");
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
    leave();
    vi.restoreAllMocks();
    vi.useRealTimers();
});

describe("joining", () => {
    it("one click: in, microphone on, camera off, and everybody has a name", async () => {
        await join("c1", "general");
        expect(room().connect).toHaveBeenCalledWith("wss://media", "secret");
        expect(room().setMicrophone).toHaveBeenCalledWith(true);
        expect(room().setCamera).not.toHaveBeenCalled();
        expect(call()).toMatchObject({ phase: "connected", chatName: "general", fullView: false });
        expect(call()?.people.map((p) => p.userId)).toEqual(["ann", "me"]);
    });

    it("a full huddle is said in the chat, not in a toast", async () => {
        ask.mockRejectedValue(new HuddleRefused("huddle_full", 25));
        await join("c1", "general");
        expect(callState()).toMatchObject({
            call: null,
            joining: null,
            full: { channelId: "c1", maxParticipants: 25 },
        });
        expect(toast.error).not.toHaveBeenCalled();
    });

    it("any other refusal says what to do", async () => {
        ask.mockRejectedValue(new HuddleRefused("huddle_minutes_used"));
        await join("c1", "general");
        expect(callState()).toMatchObject({ call: null, joining: null });
        expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("1st"), { id: "huddle" });
    });

    it("a huddle that ended between the click and the answer: asked once more", async () => {
        ask.mockRejectedValueOnce(new HuddleRefused("huddle_ended"));
        await join("c1", "general");
        expect(ask).toHaveBeenCalledTimes(2);
        expect(call()?.phase).toBe("connected");
    });

    it("a refused second chat leaves the running call alone; an accepted one ends it", async () => {
        await join("c1", "general");
        const first = room();
        ask.mockRejectedValueOnce(new HuddleRefused("huddle_full", 25));
        await join("c2", "design");
        expect(call()?.channelId).toBe("c1");
        expect(first.leave).not.toHaveBeenCalled();
        first.events.onPeople();
        expect(call()?.people).toHaveLength(2);

        await join("c2", "design");
        expect(first.leave).toHaveBeenCalled();
        expect(call()).toMatchObject({ channelId: "c2", phase: "connected" });
    });

    it("left while the server was still answering: nobody joins", async () => {
        let say: (value: JoinAnswer) => void = () => undefined;
        ask.mockReturnValueOnce(new Promise((resolve) => (say = resolve)));
        const joining = join("c1", "general");
        leave();
        say(answer());
        await joining;
        expect(rooms).toHaveLength(0);
        expect(call()).toBeNull();
    });
});

describe("when the connection closes", () => {
    beforeEach(() => join("c1", "general"));

    it("moved to another device: says so and never joins again by itself", async () => {
        room().events.onClosed("moved");
        await vi.advanceTimersByTimeAsync(10 * 60_000);
        window.dispatchEvent(new Event("online"));
        await settle();
        expect(call()).toMatchObject({ phase: "moved", people: [] });
        expect(ask).toHaveBeenCalledTimes(1);
    });

    it("'Move it here' brings it back, but starts no new huddle once it ended", async () => {
        room().events.onClosed("moved");
        rejoin();
        await settle();
        expect(call()?.phase).toBe("connected");

        room().events.onClosed("moved");
        list.mockResolvedValue([]);
        rejoin();
        await settle();
        expect(call()).toBeNull();
        expect(ask).toHaveBeenCalledTimes(2);
    });

    it.each([
        ["removed", "If you are still in the chat, you can join again"],
        ["ended", "ended"],
    ] as const)("%s: leaves, says why, and does not join again", async (reason, words) => {
        room().events.onClosed(reason);
        await vi.advanceTimersByTimeAsync(10 * 60_000);
        expect(call()).toBeNull();
        expect(toast.neutral).toHaveBeenCalledWith(expect.stringContaining(words), {
            id: "huddle",
        });
        expect(ask).toHaveBeenCalledTimes(1);
    });

    it("network lost: joins again by itself, with the microphone as it was", async () => {
        await toggleDevice("microphone");
        const { joinedAt } = call()!;
        room().events.onClosed("lost");
        expect(call()?.phase).toBe("lost");
        await settle();
        expect(rooms).toHaveLength(2);
        expect(call()).toMatchObject({ phase: "connected", joinedAt, brokenAt: null });
        expect(room().setMicrophone).not.toHaveBeenCalled();
    });

    it("keeps trying while the server cannot be reached", async () => {
        list.mockRejectedValue(new Error("Network Error"));
        room().events.onClosed("lost");
        await vi.advanceTimersByTimeAsync(20_000);
        expect(call()?.phase).toBe("lost");
        expect(list.mock.calls.length).toBeGreaterThan(2);
        list.mockResolvedValue([answer().huddle]);
        await vi.advanceTimersByTimeAsync(15_000);
        expect(call()?.phase).toBe("connected");
    });

    it("the huddle ended meanwhile: leaves instead of starting a new one", async () => {
        noteHuddleEnded({ channelId: "c1", huddleId: "h1" });
        room().events.onClosed("lost");
        await settle();
        expect(call()).toBeNull();
        expect(ask).toHaveBeenCalledTimes(1);
    });

    it("everybody was cut at once: comes back though the list is empty, but only at first", async () => {
        list.mockResolvedValue([]);
        room().events.onClosed("lost");
        await settle();
        expect(call()?.phase).toBe("connected");

        list.mockRejectedValue(new Error("Network Error"));
        room().events.onClosed("lost");
        await vi.advanceTimersByTimeAsync(70_000);
        list.mockResolvedValue([]);
        await vi.advanceTimersByTimeAsync(15_000);
        expect(call()).toBeNull();
        expect(ask).toHaveBeenCalledTimes(2);
    });

    it("no longer in the chat when it comes back: stops, and says so", async () => {
        ask.mockRejectedValue(new HuddleRefused("not_in_chat"));
        room().events.onClosed("lost");
        await vi.advanceTimersByTimeAsync(60_000);
        expect(call()).toBeNull();
        expect(ask).toHaveBeenCalledTimes(2);
        expect(toast.error).toHaveBeenCalled();
    });

    it("LiveKit mending the line itself keeps the call", () => {
        room().events.onReconnecting();
        const { brokenAt } = call()!;
        vi.advanceTimersByTime(5_000);
        room().events.onReconnecting();
        expect(call()).toMatchObject({ phase: "reconnecting", brokenAt });
        room().events.onReconnected();
        expect(call()).toMatchObject({ phase: "connected", brokenAt: null });
        expect(rooms).toHaveLength(1);
    });
});

describe("alone", () => {
    beforeEach(async () => {
        await join("c1", "general");
        others();
    });

    it("ends after ten minutes, and says why", async () => {
        expect(call()?.aloneSince).not.toBeNull();
        await vi.advanceTimersByTimeAsync(ALONE_ENDS_MS - 1000);
        expect(call()).not.toBeNull();
        await vi.advanceTimersByTimeAsync(1000);
        expect(call()).toBeNull();
        expect(toast.neutral).toHaveBeenCalledWith(expect.stringContaining("10 minutes"), {
            id: "huddle",
        });
    });

    it("'Stay' starts the ten minutes again", async () => {
        await vi.advanceTimersByTimeAsync(ALONE_ENDS_MS - 1000);
        stayAlone();
        await vi.advanceTimersByTimeAsync(ALONE_ENDS_MS - 1000);
        expect(call()).not.toBeNull();
    });

    it("somebody comes: no end", async () => {
        others("p-ann");
        expect(call()?.aloneSince).toBeNull();
        await vi.advanceTimersByTimeAsync(2 * ALONE_ENDS_MS);
        expect(call()).not.toBeNull();
    });
});

describe("devices", () => {
    it("a refused microphone: still in the call, the others are heard", async () => {
        vi.mocked(createHuddleRoom).mockImplementationOnce((events) => {
            const fake = {
                events,
                inRoom: [place("p-ann"), place("p-me", true)],
                connect: async () => undefined,
                people: () => [place("p-ann"), place("p-me", true)],
                setMicrophone: vi.fn().mockRejectedValue(new DeviceFailed("blocked")),
                leave: vi.fn(),
            };
            rooms.push(fake as never);
            return fake as never;
        });
        await join("c1", "general");
        expect(call()).toMatchObject({
            phase: "connected",
            problem: { device: "microphone", trouble: "blocked" },
        });
        await expect(toggleDevice("microphone")).resolves.toEqual({
            device: "microphone",
            trouble: "blocked",
        });
    });

    it("closing the browser's 'choose a screen' window is not a problem", async () => {
        await join("c1", "general");
        room().setScreen.mockRejectedValue(new DeviceFailed("blocked"));
        await expect(toggleDevice("screen")).resolves.toBeNull();
        expect(call()?.problem).toBeNull();
    });

    it("a problem goes when the device works", async () => {
        await join("c1", "general");
        room().setCamera.mockRejectedValueOnce(new DeviceFailed("busy"));
        await toggleDevice("camera");
        expect(call()?.problem).toEqual({ device: "camera", trouble: "busy" });
        await toggleDevice("camera");
        expect(call()?.problem).toBeNull();
    });
});

describe("whose place is it", () => {
    it("a newcomer is named by the event, or by reading the list when no event came", async () => {
        await join("c1", "general");
        others("p-ann", "p-bob");
        expect(call()?.people[1].userId).toBeNull();
        noteHuddle({
            ...answer().huddle,
            participants: [...answer().huddle.participants, { id: "p-bob", userId: "bob" }],
        });
        expect(call()?.people[1].userId).toBe("bob");
        expect(list).toHaveBeenCalled();
    });
});
