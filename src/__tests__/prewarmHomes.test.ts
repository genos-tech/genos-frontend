import { describe, expect, it, vi } from "vitest";

import {
    PREWARM_AFTER_MS,
    PREWARM_STEP_MS,
    schedulePrewarm,
    shouldPrewarm,
} from "../services/prewarmHomes";

/** A clock and an idle queue the test drives by hand. */
const makeEnv = (over: Partial<{ connection: object | null; visible: boolean }> = {}) => {
    let now = 0;
    let id = 0;
    const timers = new Map<number, { at: number; cb: () => void }>();
    const idles = new Map<number, () => void>();
    const visibleCbs: Array<() => void> = [];
    const state = { visible: over.visible ?? true };
    const env = {
        connection: over.connection ?? null,
        visible: () => state.visible,
        setTimeout: (cb: () => void, ms: number) => {
            timers.set(++id, { at: now + ms, cb });
            return id;
        },
        clearTimeout: (h: number) => void timers.delete(h),
        requestIdle: (cb: () => void) => {
            idles.set(++id, cb);
            return id;
        },
        cancelIdle: (h: number) => void idles.delete(h),
        onVisible: (cb: () => void) => {
            visibleCbs.push(cb);
            return () => void visibleCbs.splice(visibleCbs.indexOf(cb), 1);
        },
    };
    const advance = (ms: number) => {
        const end = now + ms;
        for (;;) {
            const due = [...timers.entries()]
                .filter(([, t]) => t.at <= end)
                .sort((a, b) => a[1].at - b[1].at)[0];
            if (!due) break;
            now = due[1].at;
            timers.delete(due[0]);
            due[1].cb();
            // The browser runs an idle callback once it has a free moment: here, right away.
            for (const [h, cb] of [...idles]) {
                idles.delete(h);
                cb();
            }
        }
        now = end;
    };
    const show = () => {
        state.visible = true;
        [...visibleCbs].forEach((cb) => cb());
        for (const [h, cb] of [...idles]) {
            idles.delete(h);
            cb();
        }
    };
    return { env, advance, show, state };
};

describe("shouldPrewarm (MIP-2721)", () => {
    it.each([
        ["no Network Information API", undefined, true],
        ["a fast connection", { effectiveType: "4g" }, true],
        ["Save-Data on", { saveData: true, effectiveType: "4g" }, false],
        ["3g", { effectiveType: "3g" }, false],
        ["2g", { effectiveType: "2g" }, false],
        ["slow-2g", { effectiveType: "slow-2g" }, false],
        ["an unknown type", { effectiveType: "" }, true],
    ])("%s", (_name, connection, expected) => {
        expect(shouldPrewarm(connection as never)).toBe(expected);
    });
});

describe("schedulePrewarm", () => {
    it("waits until the boot is over, then loads one section at a time", () => {
        const { env, advance } = makeEnv();
        const loaded: number[] = [];
        schedulePrewarm(
            [() => loaded.push(1), () => loaded.push(2), () => loaded.push(3)],
            env as never
        );
        advance(PREWARM_AFTER_MS - 1);
        expect(loaded).toEqual([]);
        advance(1);
        expect(loaded).toEqual([1]);
        advance(PREWARM_STEP_MS - 1);
        expect(loaded).toEqual([1]);
        advance(1);
        expect(loaded).toEqual([1, 2]);
        advance(PREWARM_STEP_MS);
        expect(loaded).toEqual([1, 2, 3]);
    });

    it("does nothing on Save-Data or a slow connection", () => {
        for (const connection of [{ saveData: true }, { effectiveType: "3g" }]) {
            const { env, advance } = makeEnv({ connection });
            const load = vi.fn();
            schedulePrewarm([load], env as never);
            advance(60_000);
            expect(load).not.toHaveBeenCalled();
        }
    });

    it("stops when cancelled, before and between sections", () => {
        const a = makeEnv();
        const first = vi.fn();
        const cancelA = schedulePrewarm([first], a.env as never);
        a.advance(PREWARM_AFTER_MS - 10);
        cancelA();
        a.advance(60_000);
        expect(first).not.toHaveBeenCalled();

        const b = makeEnv();
        const loaded: number[] = [];
        const cancelB = schedulePrewarm(
            [() => loaded.push(1), () => loaded.push(2)],
            b.env as never
        );
        b.advance(PREWARM_AFTER_MS);
        cancelB();
        b.advance(60_000);
        expect(loaded).toEqual([1]);
    });

    it("waits for a hidden tab to be shown", () => {
        const { env, advance, show } = makeEnv({ visible: false });
        const load = vi.fn();
        schedulePrewarm([load], env as never);
        advance(60_000);
        expect(load).not.toHaveBeenCalled();
        show();
        advance(0);
        expect(load).toHaveBeenCalledTimes(1);
    });

    it("a loader that throws does not stop the others", () => {
        const { env, advance } = makeEnv();
        const second = vi.fn();
        schedulePrewarm(
            [
                () => {
                    throw new Error("chunk");
                },
                second,
            ],
            env as never
        );
        advance(PREWARM_AFTER_MS + PREWARM_STEP_MS);
        expect(second).toHaveBeenCalledTimes(1);
    });
});
