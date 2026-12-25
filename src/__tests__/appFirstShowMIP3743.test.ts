import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { sayReady } from "../features/webPart/firstShow";

const said: string[] = [];

beforeEach(() => {
    said.length = 0;
    vi.useFakeTimers();
    window.ReactNativeWebView = { postMessage: (m: string) => said.push(JSON.parse(m).type) };
});

afterEach(() => {
    delete window.ReactNativeWebView;
    document.body.innerHTML = "";
    vi.useRealTimers();
});

describe("when the app's cover is lifted", () => {
    it.each(["board", "project", "dashboard"] as const)("at once for a %s", (view) => {
        sayReady(view);
        expect(said).toEqual(["ready"]);
    });

    it.each(["screen", "description"] as const)("when there is text for a %s", async (view) => {
        sayReady(view);
        expect(said).toEqual([]);
        document.body.innerHTML = '<div class="bn-editor">The plan</div>';
        await vi.advanceTimersByTimeAsync(0);
        expect(said).toEqual(["ready"]);
    });

    it("and after a moment when there is nothing to draw", async () => {
        sayReady("screen");
        await vi.advanceTimersByTimeAsync(1_499);
        expect(said).toEqual([]);
        await vi.advanceTimersByTimeAsync(1);
        expect(said).toEqual(["ready"]);
    });

    it("not at all once the screen is gone", async () => {
        sayReady("screen")();
        await vi.advanceTimersByTimeAsync(5_000);
        expect(said).toEqual([]);
    });
});
