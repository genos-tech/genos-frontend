import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "../../../components/ui/feedback/toastStore";
import {
    ALONE_ENDS_MS,
    enter,
    join,
    leave,
    rejoin,
    stayAlone,
    toggleDevice,
} from "../callController";
import { callState, patchCall, resetCallState, setCallState } from "../callStore";
import { fetchLiveHuddles, HuddleRefused, requestJoin, requestStay } from "../huddleApi";
import { createHuddleRoom, DeviceFailed, type RoomEvents, type RoomPerson } from "../huddleRoom";
import { noteHuddle, noteHuddleEnded, resetLiveHuddles, setHuddleSession } from "../liveHuddles";
import { huddlePrefs, saveHuddlePrefs } from "../prefs";
import type { JoinAnswer, LiveHuddle } from "../types";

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
    requestStay: vi.fn(),
}));
vi.mock("../../admin/services/getMyProfile", () => ({
    getMyProfile: vi.fn().mockResolvedValue({ isDemo: false }),
}));

const ask = vi.mocked(requestJoin);
const list = vi.mocked(fetchLiveHuddles);
const stay = vi.mocked(requestStay);

const MICROPHONE = { microphone: true, camera: false };
const CAMERA = { microphone: false, camera: true };

type FakeRoom = {
    events: RoomEvents;
    inRoom: RoomPerson[];
    connect: ReturnType<typeof vi.fn>;
    setMicrophone: ReturnType<typeof vi.fn>;
    setCamera: ReturnType<typeof vi.fn>;
    setScreen: ReturnType<typeof vi.fn>;
    leave: ReturnType<typeof vi.fn>;
    canSend: () => boolean;
    send: ReturnType<typeof vi.fn>;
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
/** Straight in, as the window's button does. */
const goIn = (channelId: string, chatName: string) =>
    enter(channelId, chatName, huddlePrefs().joinCamera ? CAMERA : MICROPHONE);
const settle = () => vi.advanceTimersByTimeAsync(0);
const others = (...ids: string[]) => {
    room().inRoom = [...ids.map((id) => place(id)), place("p-me", true)];
    room().events.onPeople();
};

beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    rooms = [];
    connects = async () => undefined;
    resetCallState();
    resetLiveHuddles();
    setHuddleSession({ accessToken: "t", userId: "me" });
    ask.mockReset().mockImplementation(async (_token, channelId) => answer(channelId));
    list.mockReset().mockResolvedValue(listed([answer().huddle]));
    stay.mockReset().mockResolvedValue(undefined);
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
            canSend: () => false,
            send: vi.fn(),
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
    it("in, microphone on, camera off, and everybody has a name", async () => {
        await goIn("c1", "general");
        expect(room().connect).toHaveBeenCalledWith("wss://media", "secret");
        expect(room().setMicrophone).toHaveBeenCalledWith(true);
        expect(room().setCamera).not.toHaveBeenCalled();
        expect(call()).toMatchObject({ phase: "connected", chatName: "general", window: "call" });
        expect(call()?.people.map((p) => p.userId)).toEqual(["ann", "me"]);
    });

    it.each([true, false])(
        "starting opens the window first, also with the check on joining %s",
        async (checkOnJoin) => {
            saveHuddlePrefs({ checkOnJoin });
            await join("c1", "general");
            expect(ask).not.toHaveBeenCalled();
            expect(callState()).toMatchObject({
                joining: null,
                preview: { channelId: "c1", chatName: "general" },
            });
            await enter("c1", "general", MICROPHONE);
            expect(callState().preview).toBeNull();
            expect(call()?.phase).toBe("connected");
        }
    );

    it("a huddle listed with nobody in it counts as starting one", async () => {
        saveHuddlePrefs({ checkOnJoin: false });
        noteHuddle({ ...answer().huddle, participants: [] });
        await join("c1", "general");
        expect(ask).not.toHaveBeenCalled();
        expect(callState().preview).not.toBeNull();
    });

    it("joining one that runs opens the window too", async () => {
        noteHuddle(answer().huddle);
        await join("c1", "general");
        expect(ask).not.toHaveBeenCalled();
        expect(callState().preview).toEqual({ channelId: "c1", chatName: "general" });
    });

    it("with the check off for joining: in, as this computer's settings say", async () => {
        saveHuddlePrefs({ checkOnJoin: false, joinMicrophone: false, joinCamera: true });
        noteHuddle(answer().huddle);
        await join("c1", "general");
        expect(callState().preview).toBeNull();
        expect(room().setMicrophone).not.toHaveBeenCalledWith(true);
        expect(room().setCamera).toHaveBeenCalledWith(true);
    });

    it("with the check off, one that just ended is not started again", async () => {
        saveHuddlePrefs({ checkOnJoin: false });
        noteHuddle(answer().huddle);
        ask.mockRejectedValueOnce(new HuddleRefused("huddle_ended"));
        await join("c1", "general");
        expect(ask).toHaveBeenCalledTimes(1);
        expect(callState()).toMatchObject({ call: null, joining: null });
        expect(toast.neutral).toHaveBeenCalledWith("The huddle ended.", { id: "huddle" });
    });

    it("the window for another chat stops a join that is still on its way", async () => {
        let answered: (value: JoinAnswer) => void = () => undefined;
        ask.mockReturnValueOnce(new Promise((resolve) => (answered = resolve)));
        const first = enter("c1", "general", MICROPHONE);
        await join("c2", "design");
        answered(answer("c1"));
        await first;
        expect(call()).toBeNull();
        expect(callState().preview).toEqual({ channelId: "c2", chatName: "design" });
    });

    it("a full huddle is said in the chat, not in a toast", async () => {
        ask.mockRejectedValue(new HuddleRefused("huddle_full", 25));
        await goIn("c1", "general");
        expect(callState()).toMatchObject({
            call: null,
            joining: null,
            full: { channelId: "c1", maxParticipants: 25 },
        });
        expect(toast.error).not.toHaveBeenCalled();
    });

    it("any other refusal says what to do", async () => {
        ask.mockRejectedValue(new HuddleRefused("huddle_minutes_used"));
        await goIn("c1", "general");
        expect(callState()).toMatchObject({ call: null, joining: null });
        expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("1st"), { id: "huddle" });
    });

    it.each([
        [
            "huddle_total_minutes_used",
            "Huddles are used up for this month. New minutes come on the 1st.",
        ],
        ["huddle_not_in_plan", "Your team's plan does not include huddles."],
    ] as const)("says %s in its own words", async (code, sentence) => {
        ask.mockRejectedValue(new HuddleRefused(code));
        await goIn("c1", "general");
        expect(toast.error).toHaveBeenCalledWith(sentence, { id: "huddle" });
    });

    it("a huddle that ended between the click and the answer: asked once more", async () => {
        ask.mockRejectedValueOnce(new HuddleRefused("huddle_ended"));
        await goIn("c1", "general");
        expect(ask).toHaveBeenCalledTimes(2);
        expect(call()?.phase).toBe("connected");
    });

    it("a refused second chat leaves the running call alone; an accepted one ends it", async () => {
        await goIn("c1", "general");
        const first = room();
        ask.mockRejectedValueOnce(new HuddleRefused("huddle_full", 25));
        await goIn("c2", "design");
        expect(call()?.channelId).toBe("c1");
        expect(first.leave).not.toHaveBeenCalled();
        first.events.onPeople();
        expect(call()?.people).toHaveLength(2);

        await goIn("c2", "design");
        expect(first.leave).toHaveBeenCalled();
        expect(call()).toMatchObject({ channelId: "c2", phase: "connected" });
    });

    it("left while the server was still answering: nobody joins", async () => {
        let say: (value: JoinAnswer) => void = () => undefined;
        ask.mockReturnValueOnce(new Promise((resolve) => (say = resolve)));
        const joining = goIn("c1", "general");
        leave();
        say(answer());
        await joining;
        expect(rooms).toHaveLength(0);
        expect(call()).toBeNull();
    });
});

describe("which window the call has (MIP-3973)", () => {
    beforeEach(async () => {
        await goIn("c1", "general");
        patchCall({ window: "mini" });
    });

    it("a reconnect keeps what was showing", async () => {
        room().events.onClosed("lost");
        expect(call()).toMatchObject({ phase: "lost", window: "mini" });
        await vi.advanceTimersByTimeAsync(2_000);
        expect(call()).toMatchObject({ phase: "connected", window: "mini" });
    });

    it("moved to another device: the line says so", () => {
        room().events.onClosed("moved");
        expect(call()).toMatchObject({ phase: "moved", window: "bar" });
    });

    it("'Move it here' shows the call window", () => {
        room().events.onClosed("moved");
        rejoin();
        expect(call()?.window).toBe("call");
    });

    it("another chat's huddle starts in the call window", async () => {
        await goIn("c2", "design");
        expect(call()).toMatchObject({ channelId: "c2", window: "call" });
    });
});

describe("when the connection closes", () => {
    beforeEach(() => goIn("c1", "general"));

    it("moved to another device: says so and never joins again by itself", async () => {
        room().events.onClosed("moved");
        await vi.advanceTimersByTimeAsync(10 * 60_000);
        window.dispatchEvent(new Event("online"));
        await settle();
        expect(call()).toMatchObject({ phase: "moved", people: [] });
        expect(ask).toHaveBeenCalledTimes(1);
    });

    it("moved while the camera was starting: nothing is left spinning", async () => {
        setCallState({ call: { ...call()!, backgroundStarting: true } });
        room().events.onClosed("moved");
        expect(call()?.backgroundStarting).toBe(false);
    });

    it("'Move it here' brings it back, but starts no new huddle once it ended", async () => {
        room().events.onClosed("moved");
        rejoin();
        await settle();
        expect(call()?.phase).toBe("connected");

        room().events.onClosed("moved");
        list.mockResolvedValue(listed([]));
        rejoin();
        await settle();
        expect(call()).toBeNull();
        expect(ask).toHaveBeenCalledTimes(2);
    });

    it.each([
        ["removed", "If you are still in the chat, you can join again"],
        ["ended", "The huddle ended."],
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
        list.mockResolvedValue(listed([answer().huddle]));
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
        list.mockResolvedValue(listed([]));
        room().events.onClosed("lost");
        await settle();
        expect(call()?.phase).toBe("connected");

        list.mockRejectedValue(new Error("Network Error"));
        room().events.onClosed("lost");
        await vi.advanceTimersByTimeAsync(70_000);
        list.mockResolvedValue(listed([]));
        await vi.advanceTimersByTimeAsync(15_000);
        expect(call()).toBeNull();
        expect(ask).toHaveBeenCalledTimes(2);
    });

    it("my plan starts none: waits for somebody whose plan does to come back first", async () => {
        list.mockResolvedValue(listed([]));
        ask.mockRejectedValueOnce(new HuddleRefused("huddle_needs_plan"));
        room().events.onClosed("lost");
        await settle();
        expect(call()?.phase).toBe("lost");
        await vi.advanceTimersByTimeAsync(2_000);
        expect(call()?.phase).toBe("connected");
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
        await goIn("c1", "general");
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

    it("'Stay' starts the ten minutes again, here and on the server", async () => {
        expect(stay).not.toHaveBeenCalled(); // coming to be alone tells the server nothing
        await vi.advanceTimersByTimeAsync(ALONE_ENDS_MS - 1000);
        await stayAlone();
        expect(stay).toHaveBeenCalledExactlyOnceWith("t", "h1");
        await vi.advanceTimersByTimeAsync(ALONE_ENDS_MS - 1000);
        expect(call()).not.toBeNull();
        expect(toast.error).not.toHaveBeenCalled();
    });

    it("a 'Stay' the server did not take is said, and the time that was left comes back", async () => {
        const since = call()?.aloneSince;
        stay.mockRejectedValue({ response: { status: 404 } });
        await vi.advanceTimersByTimeAsync(ALONE_ENDS_MS - 60_000);
        await stayAlone();
        expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("keep the call open"), {
            id: "huddle",
        });
        expect(call()?.aloneSince).toBe(since);
        await vi.advanceTimersByTimeAsync(60_000);
        expect(call()).toBeNull();
    });

    it("a failed 'Stay' after somebody came says nothing", async () => {
        let fail: (error: Error) => void = () => undefined;
        stay.mockReturnValue(new Promise((_, reject) => (fail = reject)));
        const pressed = stayAlone();
        others("p-ann");
        fail(new Error("Network Error"));
        await pressed;
        expect(toast.error).not.toHaveBeenCalled();
        expect(call()?.aloneSince).toBeNull();
    });

    it("a 'Stay' that fails while the connection is broken is still said", async () => {
        let fail: (error: Error) => void = () => undefined;
        stay.mockReturnValue(new Promise((_, reject) => (fail = reject)));
        const since = call()?.aloneSince;
        await vi.advanceTimersByTimeAsync(60_000);
        const pressed = stayAlone();
        room().events.onReconnecting();
        fail(new Error("Network Error"));
        await pressed;
        expect(toast.error).toHaveBeenCalledOnce();
        expect(call()).toMatchObject({ phase: "reconnecting", aloneSince: since });
    });

    it("a failed 'Stay' after I left says nothing", async () => {
        let fail: (error: Error) => void = () => undefined;
        stay.mockReturnValue(new Promise((_, reject) => (fail = reject)));
        const pressed = stayAlone();
        leave();
        fail(new Error("Network Error"));
        await pressed;
        expect(toast.error).not.toHaveBeenCalled();
        expect(call()).toBeNull();
    });

    it("a short break does not start the ten minutes again", async () => {
        const since = call()?.aloneSince;
        await vi.advanceTimersByTimeAsync(4 * 60_000);
        room().events.onReconnecting();
        await vi.advanceTimersByTimeAsync(5_000);
        room().events.onReconnected();
        expect(call()?.aloneSince).toBe(since);
        await vi.advanceTimersByTimeAsync(ALONE_ENDS_MS - 4 * 60_000 - 5_000 - 1);
        expect(call()?.phase).toBe("connected");
        await vi.advanceTimersByTimeAsync(1);
        expect(call()).toBeNull();
    });

    it("ten minutes that ran out during a break end the call once it is mended", async () => {
        await vi.advanceTimersByTimeAsync(ALONE_ENDS_MS - 2_000);
        room().events.onReconnecting();
        await vi.advanceTimersByTimeAsync(5_000);
        expect(call()?.phase).toBe("reconnecting"); // somebody may have come meanwhile
        room().events.onReconnected();
        await settle();
        expect(call()).toBeNull();
        expect(toast.neutral).toHaveBeenCalledOnce();
    });

    it("somebody who came during a break: no end", async () => {
        room().events.onReconnecting();
        room().inRoom = [place("p-ann"), place("p-me", true)];
        room().events.onPeople();
        room().events.onReconnected();
        expect(call()?.aloneSince).toBeNull();
        await vi.advanceTimersByTimeAsync(ALONE_ENDS_MS * 2);
        expect(call()?.phase).toBe("connected");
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
                canSend: () => false,
                send: vi.fn(),
            };
            rooms.push(fake as never);
            return fake as never;
        });
        await goIn("c1", "general");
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
        await goIn("c1", "general");
        room().setScreen.mockRejectedValue(new DeviceFailed("blocked"));
        await expect(toggleDevice("screen")).resolves.toBeNull();
        expect(call()?.problem).toBeNull();
    });

    it("a problem goes when the device works", async () => {
        await goIn("c1", "general");
        room().setCamera.mockRejectedValueOnce(new DeviceFailed("busy"));
        await toggleDevice("camera");
        expect(call()?.problem).toEqual({ device: "camera", trouble: "busy" });
        await toggleDevice("camera");
        expect(call()?.problem).toBeNull();
    });
});

describe("whose place is it", () => {
    it("a newcomer is named by the event, or by reading the list when no event came", async () => {
        await goIn("c1", "general");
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

describe("two chats at once", () => {
    const later = () => {
        let say: (value: JoinAnswer) => void = () => undefined;
        ask.mockReturnValueOnce(new Promise((resolve) => (say = resolve)));
        return (value: JoinAnswer) => say(value);
    };

    it("a refused second chat: the running call still follows its room", async () => {
        await goIn("c1", "general");
        ask.mockRejectedValueOnce(new HuddleRefused("huddle_full", 25));
        await goIn("c2", "design");
        await toggleDevice("microphone");
        expect(call()?.people.find((p) => p.isMe)?.micOn).toBe(false);
        others("p-ann", "p-bob");
        expect(call()?.people).toHaveLength(3);
        room().events.onClosed("ended");
        expect(call()).toBeNull();
    });

    it("the first call ends while the second is asked for: the second opens", async () => {
        await goIn("c1", "general");
        const say = later();
        const joining = goIn("c2", "design");
        room().events.onClosed("ended");
        say(answer("c2", "h2"));
        await joining;
        expect(callState()).toMatchObject({ joining: null, call: { channelId: "c2" } });
    });

    it("a lost first call goes on trying when the second chat refuses", async () => {
        await goIn("c1", "general");
        list.mockRejectedValue(new Error("Network Error"));
        room().events.onClosed("lost");
        await settle();
        ask.mockRejectedValueOnce(new HuddleRefused("unreachable"));
        await goIn("c2", "design");
        list.mockResolvedValue(listed([answer().huddle]));
        await vi.advanceTimersByTimeAsync(15_000);
        expect(call()).toMatchObject({ channelId: "c1", phase: "connected" });
    });

    it("'Leave' ends both: the call, and the one that was asked for", async () => {
        await goIn("c1", "general");
        const say = later();
        const joining = goIn("c2", "design");
        leave();
        say(answer("c2", "h2"));
        await joining;
        expect(callState()).toMatchObject({ joining: null, call: null });
        expect(rooms).toHaveLength(1);
    });
});

describe("trying again", () => {
    it("the media server cannot be reached: tries slowly, and stops after five minutes", async () => {
        connects = () => Promise.reject(new Error("could not connect"));
        list.mockResolvedValue(
            listed([{ ...answer().huddle, participants: [{ id: "p-ann", userId: "ann" }] }])
        );
        const joining = goIn("c1", "general");
        await vi.advanceTimersByTimeAsync(60_000);
        await joining;
        expect(ask.mock.calls.length).toBeLessThan(9);
        await vi.advanceTimersByTimeAsync(5 * 60_000);
        const asked = ask.mock.calls.length;
        await vi.advanceTimersByTimeAsync(5 * 60_000);
        expect(ask).toHaveBeenCalledTimes(asked);
        expect(call()?.phase).toBe("lost");
    });

    it("'Rejoin' after it stopped: tries for a while again", async () => {
        await goIn("c1", "general");
        list.mockRejectedValue(new Error("Network Error"));
        room().events.onClosed("lost");
        await vi.advanceTimersByTimeAsync(6 * 60_000);
        rejoin();
        await settle();
        list.mockResolvedValue(listed([answer().huddle]));
        await vi.advanceTimersByTimeAsync(15_000);
        expect(call()?.phase).toBe("connected");
    });

    it("'Move it here' without a connection: says so, and offers 'Rejoin'", async () => {
        await goIn("c1", "general");
        room().events.onClosed("moved");
        list.mockRejectedValue(new Error("Network Error"));
        rejoin();
        await settle();
        expect(call()).toMatchObject({ phase: "lost", brokenAt: expect.any(Number) });
    });

    it("joined on another device while this one was away: stays there", async () => {
        await goIn("c1", "general");
        list.mockRejectedValue(new Error("Network Error"));
        room().events.onClosed("lost");
        await vi.advanceTimersByTimeAsync(90_000);
        list.mockResolvedValue(listed([answer().huddle]));
        await vi.advanceTimersByTimeAsync(15_000);
        expect(call()?.phase).toBe("moved");
        expect(ask).toHaveBeenCalledTimes(1);
        rejoin();
        await settle();
        expect(call()?.phase).toBe("connected");
    });

    it("a camera turned off again while the microphone starts stays off", async () => {
        await goIn("c1", "general");
        room().inRoom = [place("p-ann"), { ...place("p-me", true), micOn: true }];
        room().events.onPeople();
        await toggleDevice("camera");
        let started: () => void = () => undefined;
        vi.mocked(createHuddleRoom).mockImplementationOnce((events) => {
            const cam = { attach: () => undefined, detach: () => undefined };
            const fake = {
                events,
                inRoom: [place("p-ann"), place("p-me", true)],
                connect: async () => undefined,
                people: () => fake.inRoom,
                setMicrophone: vi.fn(() => new Promise<void>((resolve) => (started = resolve))),
                setCamera: vi.fn(async (on: boolean) => {
                    fake.inRoom = [
                        place("p-ann"),
                        { ...place("p-me", true), camera: on ? cam : null },
                    ];
                    events.onPeople();
                }),
                leave: vi.fn(),
                canSend: () => false,
                send: vi.fn(),
            };
            rooms.push(fake as never);
            return fake as never;
        });
        room().events.onClosed("lost");
        await settle();
        await toggleDevice("camera");
        await toggleDevice("camera");
        started();
        await settle();
        expect(room().setCamera.mock.calls).toEqual([[true], [false]]);
    });

    it("a device refused in the call before says nothing about this one", async () => {
        await goIn("c1", "general");
        let refuse: (error: Error) => void = () => undefined;
        room().setMicrophone.mockReturnValueOnce(new Promise((_, reject) => (refuse = reject)));
        void toggleDevice("microphone");
        await goIn("c2", "design");
        refuse(new DeviceFailed("blocked"));
        await settle();
        list.mockResolvedValue(listed([answer("c2").huddle]));
        room().events.onClosed("lost");
        await settle();
        expect(call()).toMatchObject({ channelId: "c2", phase: "connected", problem: null });
        expect(room().setMicrophone).toHaveBeenCalledWith(true);
    });

    it("moved and back: the message about the sound does not stay", async () => {
        await goIn("c1", "general");
        room().events.onSoundBlocked(true);
        room().events.onClosed("moved");
        rejoin();
        await settle();
        expect(call()).toMatchObject({ phase: "connected", soundBlocked: false });
    });
});

describe("what it says when the huddle is over", () => {
    const said = () => vi.mocked(toast.neutral).mock.calls.map(([text]) => text);
    const cannotConnect = () => {
        connects = () => Promise.reject(new Error("could not connect"));
    };

    it("never got connected: the call could not connect", async () => {
        cannotConnect();
        list.mockResolvedValue(listed([]));
        const joining = goIn("c1", "general");
        await vi.advanceTimersByTimeAsync(2 * 60_000);
        await joining;
        expect(call()).toBeNull();
        expect(said()).toEqual(["Couldn't connect to the call. Try another network."]);
    });

    it("never got connected, and the others ended it: the same", async () => {
        cannotConnect();
        await goIn("c1", "general");
        noteHuddleEnded({ channelId: "c1", huddleId: "h1" });
        await vi.advanceTimersByTimeAsync(2_000);
        expect(said()).toEqual(["Couldn't connect to the call. Try another network."]);
    });

    it("was connected, lost the line, and it ended meanwhile: the huddle ended", async () => {
        await goIn("c1", "general");
        list.mockRejectedValue(new Error("Network Error"));
        room().events.onClosed("lost");
        await vi.advanceTimersByTimeAsync(70_000);
        list.mockResolvedValue(listed([]));
        await vi.advanceTimersByTimeAsync(15_000);
        expect(said()).toEqual(["The huddle ended."]);
    });
});

describe("once it stops trying", () => {
    const stopped = async () => {
        await goIn("c1", "general");
        list.mockRejectedValue(new Error("Network Error"));
        room().events.onClosed("lost");
        await vi.advanceTimersByTimeAsync(4 * 60_000);
        expect(call()?.retriesStopped).toBe(false);
        await vi.advanceTimersByTimeAsync(2 * 60_000);
        expect(call()).toMatchObject({ phase: "lost", retriesStopped: true });
    };

    it("says so, until 'Rejoin' starts it again", async () => {
        await stopped();
        rejoin();
        expect(call()?.retriesStopped).toBe(false);
    });

    it("the browser is online again: trying again", async () => {
        await stopped();
        window.dispatchEvent(new Event("online"));
        expect(call()?.retriesStopped).toBe(false);
    });

    it("after hours asleep it waits for a click from the start", async () => {
        await goIn("c1", "general");
        vi.setSystemTime(Date.now() + 60 * 60_000);
        await vi.advanceTimersByTimeAsync(2_000);
        expect(call()).toMatchObject({ phase: "lost", retriesStopped: true });
    });
});

describe("a computer that slept", () => {
    const HOUR = 60 * 60_000;
    const sleep = (ms: number) => vi.setSystemTime(Date.now() + ms);
    beforeEach(async () => {
        await goIn("c1", "general");
        await vi.advanceTimersByTimeAsync(5_000);
    });

    it("starts no new huddle in the place of the one it slept through", async () => {
        sleep(8 * HOUR);
        list.mockResolvedValue(listed([]));
        room().events.onReconnecting();
        room().events.onClosed("lost");
        await vi.advanceTimersByTimeAsync(20_000);
        window.dispatchEvent(new Event("online"));
        await vi.advanceTimersByTimeAsync(20_000);
        expect(ask).toHaveBeenCalledTimes(1);
    });

    it("after hours the microphone comes back only by a click", async () => {
        const first = room();
        sleep(HOUR);
        await vi.advanceTimersByTimeAsync(2_000);
        expect(first.leave).toHaveBeenCalled();
        window.dispatchEvent(new Event("online"));
        await vi.advanceTimersByTimeAsync(20_000);
        expect(call()?.phase).toBe("lost");
        expect(ask).toHaveBeenCalledTimes(1);
        rejoin();
        await settle();
        expect(call()?.phase).toBe("connected");
    });

    it("after two minutes it joins the same huddle again by itself", async () => {
        list.mockResolvedValue(
            listed([{ ...answer().huddle, participants: [{ id: "p-ann", userId: "ann" }] }])
        );
        sleep(2 * 60_000);
        await vi.advanceTimersByTimeAsync(2_000);
        expect(call()?.phase).toBe("connected");
        expect(ask).toHaveBeenCalledTimes(2);
    });
});
