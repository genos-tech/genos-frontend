import { afterEach, describe, expect, it, vi } from "vitest";

import { coalesceInFlight, resetCoalesceInFlight } from "../utils/coalesceInFlight";

const deferred = <T>() => {
    let resolve!: (v: T) => void;
    let reject!: (e: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
};

afterEach(() => resetCoalesceInFlight());

describe("coalesceInFlight (MIP-2718)", () => {
    it("runs the loader once for callers that arrive while it is in flight", async () => {
        const d = deferred<number>();
        const run = vi.fn(() => d.promise);
        const a = coalesceInFlight("k", run);
        const b = coalesceInFlight("k", run);
        expect(run).toHaveBeenCalledTimes(1);
        expect(b).toBe(a);
        d.resolve(7);
        await expect(a).resolves.toBe(7);
    });

    it("starts a new run once the first has settled, so a refresh after a write is not served by an older response", async () => {
        const run = vi
            .fn()
            .mockResolvedValueOnce("before the write")
            .mockResolvedValueOnce("after");
        await expect(coalesceInFlight("k", run)).resolves.toBe("before the write");
        await expect(coalesceInFlight("k", run)).resolves.toBe("after");
        expect(run).toHaveBeenCalledTimes(2);
    });

    it("keeps different keys apart", async () => {
        const run = vi.fn(async () => 1);
        await Promise.all([coalesceInFlight("a", run), coalesceInFlight("b", run)]);
        expect(run).toHaveBeenCalledTimes(2);
    });

    it("lets every waiting caller see a failure, and forgets it afterwards", async () => {
        const d = deferred<number>();
        const first = vi.fn(() => d.promise);
        const a = coalesceInFlight("k", first);
        const b = coalesceInFlight("k", first);
        d.reject(new Error("boom"));
        await expect(a).rejects.toThrow("boom");
        await expect(b).rejects.toThrow("boom");
        const retry = vi.fn(async () => "ok");
        await expect(coalesceInFlight("k", retry)).resolves.toBe("ok");
        expect(retry).toHaveBeenCalledTimes(1);
    });
});
