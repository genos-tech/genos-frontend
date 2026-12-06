/** MIP-2919: clicks that showed nothing while they waited now show a spinner or the top bar. */
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { exportNoteMarkdown } from "../features/notes/common/services/exportNoteMarkdown";
import { loadSpecificNote } from "../features/notes/common/services/loadSpecificNote";
import { useBusyAction } from "../hooks/common/useBusyAction";
import { isPending, resetPendingForTests } from "../services/pending/pendingStore";

vi.mock("../features/notes/common/services/loadSpecificNote", () => ({
    loadSpecificNote: vi.fn(),
}));
vi.mock("../features/notes/common/services/noteMarkdown", () => ({
    downloadMarkdown: vi.fn(),
    noteBlocksToMarkdown: vi.fn(async () => "# md"),
}));

afterEach(() => {
    resetPendingForTests();
    vi.clearAllMocks();
});

const deferred = <T,>() => {
    let resolve!: (value: T) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
};

describe("useBusyAction", () => {
    it("is busy while the action runs and runs it once for a double click", async () => {
        const gate = deferred<string>();
        const action = vi.fn(() => gate.promise);
        const { result } = renderHook(() => useBusyAction());

        let first!: Promise<string | undefined>;
        let second!: Promise<string | undefined>;
        act(() => {
            first = result.current.run(action);
            second = result.current.run(action);
        });
        expect(result.current.busy).toBe(true);
        expect(action).toHaveBeenCalledTimes(1);
        await expect(second).resolves.toBeUndefined();

        await act(async () => {
            gate.resolve("done");
            await first;
        });
        expect(result.current.busy).toBe(false);
        await expect(first).resolves.toBe("done");
    });

    it("ends busy when the action rejects, and can run again", async () => {
        const { result } = renderHook(() => useBusyAction());
        await act(async () => {
            await result.current.run(() => Promise.reject(new Error("no"))).catch(() => undefined);
        });
        expect(result.current.busy).toBe(false);

        const again = vi.fn(async () => 1);
        await act(async () => {
            await result.current.run(again);
        });
        expect(again).toHaveBeenCalledTimes(1);
    });

    it("stays busy after a success that leaves the page, and frees itself after a failure", async () => {
        const { result } = renderHook(() => useBusyAction());
        await act(async () => {
            await result.current.run(
                async () => true,
                (ok) => ok
            );
        });
        expect(result.current.busy).toBe(true);

        const failed = renderHook(() => useBusyAction());
        await act(async () => {
            await failed.result.current.run(
                async () => false,
                (ok) => ok
            );
        });
        expect(failed.result.current.busy).toBe(false);
    });

    it("does not set state after the component is gone", async () => {
        const gate = deferred<void>();
        const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const { result, unmount } = renderHook(() => useBusyAction());
        let pending!: Promise<void | undefined>;
        act(() => {
            pending = result.current.run(() => gate.promise);
        });
        unmount();
        gate.resolve();
        await pending;
        expect(errors).not.toHaveBeenCalled();
        errors.mockRestore();
    });
});

describe("a menu item with no control to spin shows the top bar", () => {
    const args = {
        accessToken: "t",
        myself: {} as never,
        noteId: 1,
        noteType: 1 as const,
    };

    it("exportNoteMarkdown is pending while the note is fetched, and after a failure", async () => {
        const gate = deferred<{ title: string; body: unknown[] }>();
        vi.mocked(loadSpecificNote).mockReturnValueOnce(gate.promise as never);
        const done = exportNoteMarkdown(args);
        expect(isPending()).toBe(true);
        gate.resolve({ title: "T", body: [] });
        await done;
        expect(isPending()).toBe(false);

        const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
        vi.mocked(loadSpecificNote).mockRejectedValueOnce(new Error("offline"));
        await exportNoteMarkdown(args);
        expect(isPending()).toBe(false);
        errors.mockRestore();
    });
});
