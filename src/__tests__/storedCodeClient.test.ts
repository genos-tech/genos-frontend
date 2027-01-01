// The page's end of `drop-unused-code` / `which-build` in `public/sw.js`.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { startStoredCodeCleanup } from "../services/notifications/storedCode";

const posted = vi.fn();
let onMessage: ((event: unknown) => void) | undefined;

beforeEach(() => {
    vi.useFakeTimers();
    onMessage = undefined;
    posted.mockClear();
    document.head.innerHTML = '<meta name="genos-build" content="abc123">';
    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
    Object.defineProperty(navigator, "serviceWorker", {
        configurable: true,
        value: {
            addEventListener: (_type: string, fn: (event: unknown) => void) => (onMessage = fn),
            ready: Promise.resolve({ active: { postMessage: posted } }),
        },
    });
});

afterEach(() => {
    vi.useRealTimers();
    delete (navigator as { serviceWorker?: unknown }).serviceWorker;
    document.head.innerHTML = "";
});

describe("startStoredCodeCleanup", () => {
    it("asks the worker once, well after the start", async () => {
        startStoredCodeCleanup();
        await vi.advanceTimersByTimeAsync(10_000);
        expect(posted).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(60_000);
        expect(posted.mock.calls).toEqual([[{ type: "drop-unused-code", build: "abc123" }]]);
    });

    it("answers which build it is", () => {
        startStoredCodeCleanup();
        const port = { postMessage: vi.fn() };
        onMessage!({ data: { type: "which-build" }, ports: [port] });
        onMessage!({ data: { type: "push-received" }, ports: [] });
        expect(port.postMessage.mock.calls).toEqual([[{ build: "abc123" }]]);
    });

    it("does nothing on a page that names no build", async () => {
        document.head.innerHTML = "";
        startStoredCodeCleanup();
        await vi.advanceTimersByTimeAsync(60_000);
        expect(onMessage).toBeUndefined();
        expect(posted).not.toHaveBeenCalled();
    });
});
