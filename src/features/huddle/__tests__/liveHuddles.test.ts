import { beforeEach, describe, expect, it, vi } from "vitest";

import { getMyProfile } from "../../admin/services/getMyProfile";
import { fetchLiveHuddles } from "../huddleApi";
import {
    isHuddleOver,
    liveHuddleIn,
    noteHuddle,
    noteHuddleEnded,
    noteHuddleStarted,
    noteILeft,
    refreshLiveHuddles,
    resetLiveHuddles,
    setHuddleSession,
    subscribeLiveHuddles,
} from "../liveHuddles";
import { ringState } from "../ringing";
import type { LiveHuddle } from "../types";

const listed = (huddles: LiveHuddle[], quiet: string[] = []) => ({
    huddles,
    missed: [],
    dismissed: [],
    quiet,
    rings: [],
    canStart: true,
});

vi.mock("../huddleApi", () => ({ fetchLiveHuddles: vi.fn() }));
vi.mock("../../admin/services/getMyProfile", () => ({ getMyProfile: vi.fn() }));

const list = vi.mocked(fetchLiveHuddles);
const profile = vi.mocked(getMyProfile);
const ME = { accessToken: "t", userId: "me" };
const huddle = (channelId: string, huddleId: string, ...users: string[]): LiveHuddle => ({
    huddleId,
    channelId,
    participants: users.map((userId) => ({ id: `p-${userId}`, userId })),
});
const who = (channelId: string) => liveHuddleIn(channelId)?.participants.map((p) => p.userId);

beforeEach(() => {
    vi.useRealTimers();
    resetLiveHuddles();
    list.mockReset().mockResolvedValue(listed([]));
    profile.mockReset().mockResolvedValue({ isDemo: false } as never);
    setHuddleSession(ME);
});

describe("whether this person has huddles", () => {
    it("asks nothing signed out", async () => {
        setHuddleSession(null);
        await refreshLiveHuddles();
        expect(list).not.toHaveBeenCalled();
    });

    it("switched off on the server: no marker, no profile read, and not asked at every reconnect", async () => {
        vi.useFakeTimers();
        list.mockResolvedValue("off");
        await refreshLiveHuddles();
        await refreshLiveHuddles();
        expect(list).toHaveBeenCalledTimes(1);
        expect(profile).not.toHaveBeenCalled();
        // Switched on later: a tab that stays open finds out.
        vi.advanceTimersByTime(11 * 60_000);
        list.mockResolvedValue(listed([huddle("c1", "h1", "ann")]));
        await refreshLiveHuddles();
        expect(who("c1")).toEqual(["ann"]);
    });

    it("switched off: asked twice at load, the server is still asked once", async () => {
        list.mockResolvedValue("off");
        await Promise.all([refreshLiveHuddles(), refreshLiveHuddles()]);
        expect(list).toHaveBeenCalledTimes(1);
    });

    it("a demo visitor has none", async () => {
        profile.mockResolvedValue({ isDemo: true } as never);
        list.mockResolvedValue(listed([huddle("c1", "h1", "ann")]));
        await refreshLiveHuddles();
        expect(liveHuddleIn("c1")).toBeUndefined();
    });

    it("another person starts from nothing", async () => {
        list.mockResolvedValue(listed([huddle("c1", "h1", "ann")]));
        await refreshLiveHuddles();
        setHuddleSession({ accessToken: "t2", userId: "me" });
        expect(who("c1")).toEqual(["ann"]);
        setHuddleSession({ accessToken: "t3", userId: "other" });
        expect(liveHuddleIn("c1")).toBeUndefined();
    });
});

describe("the live markers", () => {
    it("a read replaces what was there: a huddle that ended in between is gone", async () => {
        list.mockResolvedValueOnce(listed([huddle("c1", "h1", "ann")]));
        await refreshLiveHuddles();
        list.mockResolvedValueOnce(listed([huddle("c2", "h2", "bob")]));
        await refreshLiveHuddles();
        expect(liveHuddleIn("c1")).toBeUndefined();
        expect(who("c2")).toEqual(["bob"]);
    });

    it("a read that failed changes nothing", async () => {
        list.mockResolvedValueOnce(listed([huddle("c1", "h1", "ann")]));
        await refreshLiveHuddles();
        list.mockRejectedValueOnce(new Error("503"));
        await refreshLiveHuddles();
        expect(who("c1")).toEqual(["ann"]);
    });

    it("events that came during the read win over it", async () => {
        let answer: (value: ReturnType<typeof listed>) => void = () => undefined;
        list.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
        const reading = refreshLiveHuddles();
        noteHuddle(huddle("c1", "h1", "ann", "bob"));
        noteHuddle(huddle("c2", "h2", "cid"));
        noteHuddleEnded({ channelId: "c2", huddleId: "h2" });
        answer(
            listed([
                huddle("c1", "h1", "ann"),
                huddle("c2", "h2", "cid"),
                huddle("c3", "h3", "dan"),
            ])
        );
        await reading;
        expect(who("c1")).toEqual(["ann", "bob"]);
        expect(liveHuddleIn("c2")).toBeUndefined();
        expect(who("c3")).toEqual(["dan"]);
    });

    it("an event during the read does not lose how many fit", async () => {
        let answer: (value: ReturnType<typeof listed>) => void = () => undefined;
        list.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
        const reading = refreshLiveHuddles();
        noteHuddle(huddle("c1", "h1", "ann", "bob"));
        answer(listed([{ ...huddle("c1", "h1", "ann"), maxParticipants: 25 }]));
        await reading;
        expect(who("c1")).toEqual(["ann", "bob"]);
        expect(liveHuddleIn("c1")?.maxParticipants).toBe(25);
    });

    it("asked while a read runs, it reads once more after it", async () => {
        await Promise.all([refreshLiveHuddles(), refreshLiveHuddles(), refreshLiveHuddles()]);
        expect(list).toHaveBeenCalledTimes(2);
    });

    it("an event names everybody, and keeps how many fit", async () => {
        list.mockResolvedValue(listed([{ ...huddle("c1", "h1", "ann"), maxParticipants: 25 }]));
        await refreshLiveHuddles();
        noteHuddle(huddle("c1", "h1", "bob"));
        expect(who("c1")).toEqual(["bob"]);
        expect(liveHuddleIn("c1")?.maxParticipants).toBe(25);
    });

    it("a late word about an older huddle does not touch the one that runs", () => {
        noteHuddle(huddle("c1", "new", "ann"));
        noteHuddleEnded({ channelId: "c1", huddleId: "old" });
        noteHuddle(huddle("c1", "old"));
        noteHuddle(huddle("c1", "old", "zed"));
        expect(who("c1")).toEqual(["ann"]);
        expect(isHuddleOver("old")).toBe(true);
    });

    it("nobody in it: no marker", () => {
        noteHuddle(huddle("c1", "h1", "ann"));
        noteHuddle(huddle("c1", "h1"));
        expect(liveHuddleIn("c1")).toBeUndefined();
    });

    it("my own leaving shows at once", () => {
        noteHuddle(huddle("c1", "h1", "me", "ann"));
        noteILeft("c1");
        expect(who("c1")).toEqual(["ann"]);
        const told = vi.fn();
        const stop = subscribeLiveHuddles(told);
        noteILeft("nowhere");
        expect(told).not.toHaveBeenCalled();
        stop();
    });
});

describe("a huddle that starts", () => {
    const direct = { ...huddle("c1", "h1", "ann"), channelKind: 1 };
    const rings = () => ringState().rings.map((r) => [r.huddleId, r.state, r.quiet]);

    beforeEach(async () => {
        await refreshLiveHuddles();
        list.mockClear();
    });

    it("in a direct message: asks the server whether it rings, and keeps it quiet", async () => {
        list.mockResolvedValue(listed([{ ...direct, ageSeconds: 0 }], ["h1"]));
        noteHuddleStarted(direct);
        expect(rings()).toEqual([]);
        await vi.waitFor(() => expect(rings()).toEqual([["h1", "ringing", true]]));
    });

    it("rings when the server does not call it quiet", async () => {
        list.mockResolvedValue(listed([{ ...direct, ageSeconds: 0 }]));
        noteHuddleStarted(direct);
        await vi.waitFor(() => expect(rings()).toEqual([["h1", "ringing", false]]));
    });

    it("rings when the server cannot be asked", async () => {
        list.mockRejectedValue(new Error("503"));
        noteHuddleStarted(direct);
        await vi.waitFor(() => expect(rings()).toEqual([["h1", "ringing", false]]));
    });

    it("does not ring when it ended while the server was asked", async () => {
        noteHuddleStarted(direct);
        noteHuddleEnded(direct);
        await refreshLiveHuddles();
        expect(rings()).toEqual([]);
    });

    it("the one I started: nothing to ask", () => {
        noteHuddleStarted({ ...direct, participants: [{ id: "p-me", userId: "me" }] });
        expect(rings()).toEqual([]);
        expect(list).not.toHaveBeenCalled();
    });

    it("elsewhere: told at once, with nothing to ask", () => {
        noteHuddleStarted({ ...direct, channelKind: 2 });
        expect(rings()).toEqual([["h1", "started", false]]);
        expect(list).not.toHaveBeenCalled();
    });
});
