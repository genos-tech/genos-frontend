/** MIP-2775: the top progress bar for waits that have no control to spin. */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TopProgressBar } from "../components/ui/feedback/TopProgressBar";
import {
    beginPending,
    isPending,
    PENDING_FAILSAFE_MS,
    resetPendingForTests,
    subscribePending,
    trackPending,
} from "../services/pending/pendingStore";

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
    vi.useFakeTimers();
});
afterEach(() => {
    resetPendingForTests();
    vi.useRealTimers();
});

describe("pendingStore", () => {
    it("is pending until the promise settles, and passes the result through", async () => {
        const result = trackPending(wait(1000).then(() => "done"));
        expect(isPending()).toBe(true);
        await advance(1000);
        expect(isPending()).toBe(false);
        await expect(result).resolves.toBe("done");
    });

    it("ends on a rejection and keeps the rejection", async () => {
        const result = trackPending(Promise.reject(new Error("no")));
        await expect(result).rejects.toThrow("no");
        expect(isPending()).toBe(false);
    });

    it("overlapping waits keep one bar: listeners hear only the first start and last end", async () => {
        const listener = vi.fn();
        subscribePending(listener);
        void trackPending(wait(100));
        void trackPending(wait(300));
        await advance(100);
        expect(isPending()).toBe(true);
        expect(listener).toHaveBeenCalledTimes(1);
        await advance(200);
        expect(isPending()).toBe(false);
        expect(listener).toHaveBeenCalledTimes(2);
    });

    it("gives up on a wait that never ends, and a late end does not undercount", async () => {
        const end = beginPending();
        await advance(PENDING_FAILSAFE_MS);
        expect(isPending()).toBe(false);
        const other = beginPending();
        end();
        expect(isPending()).toBe(true);
        other();
        expect(isPending()).toBe(false);
    });
});

describe("TopProgressBar", () => {
    const mount = () =>
        render(
            <CssVarsProvider>
                <TopProgressBar />
            </CssVarsProvider>
        );
    const bar = () => screen.getByTestId("top-progress-bar");

    it("is hidden from everyone while idle", () => {
        mount();
        expect(bar()).not.toBeVisible();
        expect(screen.queryByRole("progressbar")).toBeNull();
        expect(document.body).not.toHaveAttribute("aria-busy");
    });

    it("shows only after the 150 ms delay and marks the page busy while waiting", async () => {
        mount();
        await act(async () => {
            void trackPending(wait(1000));
        });
        expect(bar()).toHaveAttribute("data-pending", "true");
        expect(getComputedStyle(bar()).transitionDelay).toBe("150ms");
        expect(document.body).toHaveAttribute("aria-busy", "true");

        await advance(1000);
        expect(bar()).toHaveAttribute("data-pending", "false");
        expect(getComputedStyle(bar()).transitionDelay).toBe("0ms");
        expect(document.body).not.toHaveAttribute("aria-busy");
    });
});
