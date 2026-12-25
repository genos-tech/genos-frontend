/** MIP-3895: which huddles ring, which were missed, and what stops the ringing. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { isBlockedPerson } from "../../safety/blockStore";
import { requestDismiss } from "../huddleApi";
import {
    closeRing,
    dismissRing,
    followHuddles,
    noteDismissed,
    noteMissed,
    offerHuddle,
    resetRings,
    RING_MS,
    ringState,
} from "../ringing";
import type { LiveHuddle } from "../types";

vi.mock("../huddleApi", () => ({ requestDismiss: vi.fn() }));
vi.mock("../../safety/blockStore", () => ({ isBlockedPerson: vi.fn(() => false) }));

const huddle = (patch: Partial<LiveHuddle> = {}, ...users: string[]): LiveHuddle => ({
    huddleId: "h1",
    channelId: "c1",
    channelKind: 1,
    participants: (users.length ? users : ["ann"]).map((userId) => ({
        id: `p-${userId}`,
        userId,
    })),
    ...patch,
});
const running = (...huddles: LiveHuddle[]) => new Map(huddles.map((h) => [h.channelId, h]));
const rings = () => ringState().rings.map(({ huddleId, state, live }) => [huddleId, state, live]);

beforeEach(() => {
    vi.useFakeTimers();
    resetRings();
    vi.mocked(requestDismiss).mockReset().mockResolvedValue(undefined);
    vi.mocked(isBlockedPerson).mockReturnValue(false);
});
afterEach(() => vi.useRealTimers());

describe("a direct message", () => {
    it("rings for half a minute, then is missed and can still be joined", () => {
        offerHuddle(huddle(), "me", 0, true);
        expect(rings()).toEqual([["h1", "ringing", true]]);
        vi.advanceTimersByTime(RING_MS - 1);
        expect(rings()).toEqual([["h1", "ringing", true]]);
        vi.advanceTimersByTime(1);
        expect(rings()).toEqual([["h1", "missed", true]]);
    });

    it("found running late: what is left of the ringing, or none", () => {
        offerHuddle(huddle(), "me", RING_MS - 5_000, false);
        vi.advanceTimersByTime(5_000);
        expect(rings()).toEqual([["h1", "missed", true]]);
        resetRings();
        offerHuddle(huddle(), "me", RING_MS + 1, false);
        expect(rings()).toEqual([["h1", "missed", true]]);
    });

    it("the caller giving up makes it missed at once", () => {
        offerHuddle(huddle(), "me", 0, true);
        followHuddles(running(), "me");
        expect(rings()).toEqual([["h1", "missed", false]]);
    });

    it("answering anywhere ends it, and it does not ring again", () => {
        offerHuddle(huddle(), "me", 0, true);
        followHuddles(running(huddle({}, "ann", "me")), "me");
        expect(rings()).toEqual([]);
        offerHuddle(huddle(), "me", 0, false);
        expect(rings()).toEqual([]);
    });

    it("Not now removes it and tells the server", () => {
        offerHuddle(huddle(), "me", 0, true);
        dismissRing("h1", "token");
        expect(rings()).toEqual([]);
        expect(requestDismiss).toHaveBeenCalledWith("token", "h1");
        vi.advanceTimersByTime(RING_MS);
        offerHuddle(huddle(), "me", 0, false);
        expect(rings()).toEqual([]);
    });

    it("declined on another device: gone here too", () => {
        offerHuddle(huddle(), "me", 0, true);
        noteDismissed(["h1"]);
        expect(rings()).toEqual([]);
    });

    it("a group huddle that is over before its news was told leaves nothing", () => {
        offerHuddle(huddle({ channelKind: 2 }), "me", 0, true);
        followHuddles(new Map(), "me");
        expect(rings()).toEqual([]);
    });

    it("called again after it was missed or declined: rings again", () => {
        offerHuddle(huddle(), "me", 0, true);
        followHuddles(running(), "me");
        offerHuddle(huddle(), "me", 0, true);
        expect(rings()).toEqual([["h1", "ringing", true]]);
        dismissRing("h1", "token");
        offerHuddle(huddle(), "me", 0, true);
        expect(rings()).toEqual([["h1", "ringing", true]]);
    });

    it("my own huddle and a blocked person's do not ring", () => {
        offerHuddle(huddle({}, "me"), "me", 0, true);
        vi.mocked(isBlockedPerson).mockReturnValue(true);
        offerHuddle(huddle({ huddleId: "h2" }), "me", 0, true);
        noteMissed([{ huddleId: "h3", channelId: "c3", callerId: "ann" }]);
        expect(rings()).toEqual([]);
    });
});

describe("another chat", () => {
    it("is told only when it starts, not when it is found running", () => {
        offerHuddle(huddle({ channelKind: 2 }), "me", 0, false);
        expect(rings()).toEqual([]);
        offerHuddle(huddle({ channelKind: 2 }), "me", 0, true);
        expect(rings()).toEqual([["h1", "started", true]]);
        closeRing("h1");
        offerHuddle(huddle({ channelKind: 2 }), "me", 0, false);
        expect(rings()).toEqual([]);
    });
});

describe("the missed list", () => {
    it("shows one notice for a chat, the newest", () => {
        noteMissed([
            { huddleId: "new", channelId: "c1", callerId: "ann" },
            { huddleId: "old", channelId: "c1", callerId: "ann" },
        ]);
        expect(rings()).toEqual([["new", "missed", false]]);
    });

    it("never takes the place of a call that runs", () => {
        offerHuddle(huddle(), "me", 0, true);
        noteMissed([{ huddleId: "old", channelId: "c1", callerId: "ann" }]);
        expect(rings()).toEqual([["h1", "ringing", true]]);
    });
});
