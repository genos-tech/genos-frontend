import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { IN_CALL_LOCK } from "../ringing";
import { startRinging } from "../ringSound";

/** Web Locks as the sound uses them: one exclusive lock, given back when the callback settles. */
const fakeLocks = () => {
    const held = new Set<string>();
    return {
        held,
        query: async () => ({ held: [...held].map((name) => ({ name })) }),
        request: async (name: string, _: unknown, run: (lock: object | null) => unknown) => {
            if (held.has(name)) return run(null);
            held.add(name);
            try {
                return await run({ name });
            } finally {
                held.delete(name);
            }
        },
    };
};

const opened = vi.fn();

class FakeContext {
    currentTime = 0;
    destination = {};
    constructor() {
        opened();
    }
    createGain() {
        const gain = {
            value: 0,
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
        };
        return { gain, connect: (to: unknown) => to };
    }
    createOscillator() {
        return { frequency: { value: 0 }, connect: (to: unknown) => to, start() {}, stop() {} };
    }
    resume = async () => undefined;
    close = async () => undefined;
}

const settle = () => new Promise((done) => setTimeout(done, 0));

describe("the ring's sound", () => {
    let locks: ReturnType<typeof fakeLocks>;

    beforeEach(() => {
        opened.mockClear();
        locks = fakeLocks();
        vi.stubGlobal("AudioContext", FakeContext);
        Object.defineProperty(navigator, "locks", { configurable: true, value: locks });
    });

    afterEach(() => {
        Reflect.deleteProperty(navigator, "locks");
        vi.unstubAllGlobals();
    });

    it("starts again right after it was stopped", async () => {
        const first = startRinging(30_000);
        await settle();
        first();
        const second = startRinging(30_000);
        await settle();
        expect(opened).toHaveBeenCalledTimes(2);
        second();
        await settle();
    });

    it("stays quiet while a tab of this browser is in a call", async () => {
        locks.held.add(IN_CALL_LOCK);
        const stop = startRinging(30_000);
        await settle();
        expect(opened).not.toHaveBeenCalled();
        stop();
    });
});
