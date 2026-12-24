/**
 * The thread task selection runs when the selected thread changes, not when the visibility
 * flag or the task manager object changes.
 */
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useThreadTaskHandling } from "../hooks/common/useThreadTaskHandling";

const thread = (taskId: number | null) => ({ chatId: "c", taskId });

describe("useThreadTaskHandling", () => {
    it("selects the thread's task once, on the thread change", () => {
        const setCurrentPreviewTaskId = vi.fn();
        const { rerender } = renderHook((p) => useThreadTaskHandling(p), {
            initialProps: {
                useCM: { currentThreadChat: thread(7), isThreadVisible: true },
                useTM: { setCurrentPreviewTaskId },
            },
        });
        expect(setCurrentPreviewTaskId).toHaveBeenCalledTimes(1);
        expect(setCurrentPreviewTaskId).toHaveBeenCalledWith(7, undefined);
        const t = thread(7);
        rerender({
            useCM: { currentThreadChat: t, isThreadVisible: true },
            useTM: { setCurrentPreviewTaskId },
        });
        expect(setCurrentPreviewTaskId).toHaveBeenCalledTimes(2); // new thread object
        rerender({
            useCM: { currentThreadChat: t, isThreadVisible: false },
            useTM: { setCurrentPreviewTaskId: vi.fn() },
        });
        rerender({
            useCM: { currentThreadChat: t, isThreadVisible: true },
            useTM: { setCurrentPreviewTaskId },
        });
        expect(setCurrentPreviewTaskId).toHaveBeenCalledTimes(2); // visibility alone: no run
    });

    it("uses the latest manager and visibility when the thread changes", () => {
        const first = vi.fn();
        const latest = vi.fn();
        const { rerender } = renderHook((p) => useThreadTaskHandling(p), {
            initialProps: {
                useCM: { currentThreadChat: thread(1), isThreadVisible: false },
                useTM: { setCurrentPreviewTaskId: first },
            },
        });
        expect(first).not.toHaveBeenCalled();
        rerender({
            useCM: { currentThreadChat: thread(2), isThreadVisible: true },
            useTM: { setCurrentPreviewTaskId: latest },
        });
        expect(latest).toHaveBeenCalledWith(2, undefined);
        expect(first).not.toHaveBeenCalled();
    });

    it("ignores a thread with no real task id", () => {
        const set = vi.fn();
        renderHook(() =>
            useThreadTaskHandling({
                useCM: { currentThreadChat: thread(0), isThreadVisible: true },
                useTM: { setCurrentPreviewTaskId: set },
            })
        );
        expect(set).not.toHaveBeenCalled();
    });
});
