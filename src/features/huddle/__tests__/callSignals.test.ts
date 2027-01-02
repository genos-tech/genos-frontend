import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    MINE,
    raiseHand,
    react,
    REACTION_MS,
    resetSignals,
    signals,
    signalsArrived,
    signalsConnected,
    signalsGone,
    signalsLost,
    signalsReceived,
} from "../callSignals";

let sent: [unknown, string | undefined][] = [];
const line = (canSend = true) => ({
    canSend: () => canSend,
    send: vi.fn(async (data: Uint8Array, to?: string) => {
        sent.push([JSON.parse(new TextDecoder().decode(data)), to]);
    }),
});
const bytes = (message: unknown) => new TextEncoder().encode(JSON.stringify(message));

beforeEach(() => {
    vi.useFakeTimers();
    sent = [];
    resetSignals();
});
afterEach(() => vi.useRealTimers());

describe("reactions and raised hands (MIP-3964)", () => {
    it("nothing to send or show where the server does not allow it", () => {
        signalsConnected(line(false));
        react("👍");
        raiseHand(true);
        expect(sent).toEqual([]);
        expect(signals()).toMatchObject({ canSend: false, myHand: false });
        expect(signals().reactions.size).toBe(0);
    });

    it("asks who has a hand up when it gets in", () => {
        signalsConnected(line());
        expect(sent).toEqual([[{ t: "ask" }, undefined]]);
    });

    it("says it again, for those who had not yet been told that I am back (MIP-4055)", () => {
        signalsConnected(line());
        raiseHand(true);
        signalsLost();
        signalsConnected(line());
        sent = [];
        vi.advanceTimersByTime(5000);
        const ask = [{ t: "ask" }, undefined];
        const up = [{ t: "hand", up: true }, undefined];
        expect(sent).toEqual([ask, up, ask, up]);
    });

    it("says nothing again once the connection or the call is gone, or the hand is down", () => {
        signalsConnected(line());
        signalsLost();
        signalsConnected(line());
        resetSignals();
        signalsConnected(line());
        raiseHand(true);
        raiseHand(false);
        sent = [];
        vi.advanceTimersByTime(60_000);
        // One call's worth of timers is left, and no hand in them.
        expect(sent).toEqual([
            [{ t: "ask" }, undefined],
            [{ t: "ask" }, undefined],
        ]);
    });

    it("a reaction shows for a few seconds, mine too", () => {
        signalsConnected(line());
        react("🎉");
        signalsReceived("ann", bytes({ t: "react", e: "👍" }));
        expect([...signals().reactions]).toEqual([
            [MINE, "🎉"],
            ["ann", "👍"],
        ]);
        vi.advanceTimersByTime(REACTION_MS);
        expect(signals().reactions.size).toBe(0);
    });

    it("a hand stays until it is lowered", () => {
        signalsConnected(line());
        signalsReceived("ann", bytes({ t: "hand", up: true }));
        vi.advanceTimersByTime(60_000);
        expect(signals().hands.has("ann")).toBe(true);
        signalsReceived("ann", bytes({ t: "hand", up: false }));
        expect(signals().hands.has("ann")).toBe(false);
    });

    it("tells a newcomer, and somebody who asks, that my hand is up", () => {
        signalsConnected(line());
        raiseHand(true);
        sent = [];
        signalsArrived("bo");
        signalsReceived("cy", bytes({ t: "ask" }));
        signalsReceived("cy", bytes({ t: "ask" }));
        expect(sent).toEqual([
            [{ t: "hand", up: true }, "bo"],
            [{ t: "hand", up: true }, "cy"],
        ]);
    });

    it("keeps my hand up over a lost connection and says it again", () => {
        signalsConnected(line());
        raiseHand(true);
        signalsReceived("ann", bytes({ t: "hand", up: true }));
        signalsLost();
        expect(signals()).toMatchObject({ myHand: true, canSend: false });
        expect(signals().hands.size).toBe(0);
        sent = [];
        signalsConnected(line());
        expect(sent).toContainEqual([{ t: "hand", up: true }, undefined]);
    });

    it("forgets a person who left, and everything when the call is over", () => {
        signalsConnected(line());
        signalsReceived("ann", bytes({ t: "hand", up: true }));
        signalsGone("ann");
        expect(signals().hands.size).toBe(0);
        raiseHand(true);
        resetSignals();
        expect(signals().myHand).toBe(false);
    });

    it.each([
        ["not JSON", new TextEncoder().encode("{")],
        ["null", bytes(null)],
        ["a word of its own as a reaction", bytes({ t: "react", e: "hello" })],
        ["a hand that is neither up nor down", bytes({ t: "hand", up: "yes" })],
        ["too long", bytes({ t: "hand", up: true, pad: "x".repeat(200) })],
    ])("drops %s", (_, data) => {
        signalsConnected(line());
        signalsReceived("ann", data);
        expect(signals().hands.size).toBe(0);
        expect(signals().reactions.size).toBe(0);
    });
});
