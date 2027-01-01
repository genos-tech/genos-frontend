// The "copied" feedback leaves no timer behind when its chip goes away (MIP-4230): one fired after
// a test file had ended and failed the whole run.

import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useCopyState } from "../features/tasks/components/useCopyState";

const click = { stopPropagation: () => {} } as React.SyntheticEvent;
let written: () => void;

beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: () => new Promise<void>((resolve) => (written = resolve)) },
    });
});
afterEach(() => vi.useRealTimers());

const copy = async (hook: { current: ReturnType<typeof useCopyState> }) => {
    await act(async () => {
        hook.current.onClick("MIP-1")(click);
        written();
    });
};

describe("useCopyState", () => {
    it("says copied for 1.2 seconds, counted from the last copy", async () => {
        const { result } = renderHook(useCopyState);
        await copy(result);
        await act(async () => void vi.advanceTimersByTime(1000));
        await copy(result);
        await act(async () => void vi.advanceTimersByTime(1000));
        expect(result.current.copied).toBe(true);
        await act(async () => void vi.advanceTimersByTime(200));
        expect(result.current.copied).toBe(false);
    });

    it("leaves no timer when the chip goes away", async () => {
        const { result, unmount } = renderHook(useCopyState);
        await copy(result);
        unmount();
        expect(vi.getTimerCount()).toBe(0);
    });

    it("starts none when the chip went away before the clipboard answered", async () => {
        const { result, unmount } = renderHook(useCopyState);
        result.current.onClick("MIP-1")(click);
        unmount();
        await act(async () => written());
        expect(vi.getTimerCount()).toBe(0);
    });
});
