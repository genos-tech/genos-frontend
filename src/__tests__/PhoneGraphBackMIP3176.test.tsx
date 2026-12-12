/** MIP-3176: Back closes a dialog's layers one at a time instead of leaving the page. */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useCloseOnBack } from "../hooks/common/useCloseOnBack";
import {
    modalHistoryDepth,
    pushModalPage,
    resetModalHistoryForTests,
    subscribeModalHistory,
} from "../utils/modalHistory";

const settle = () => act(() => new Promise<void>((r) => setTimeout(r, 50)));
const goBack = async () => {
    window.history.back();
    await settle();
};

beforeEach(() => {
    resetModalHistoryForTests();
    window.history.replaceState(null, "", "/workspace/tasks");
});
afterEach(() => resetModalHistoryForTests());

describe("Back closes a dialog", () => {
    const layer = () => {
        const onClose = vi.fn();
        const hook = renderHook(({ open }) => useCloseOnBack(open, onClose), {
            initialProps: { open: true },
        });
        return { onClose, ...hook };
    };

    it("closes one layer per Back, the last opened first", async () => {
        const graph = layer();
        const milestone = layer();
        await goBack();
        expect(milestone.onClose).toHaveBeenCalledTimes(1);
        expect(graph.onClose).not.toHaveBeenCalled();
        milestone.unmount();
        await goBack();
        expect(graph.onClose).toHaveBeenCalledTimes(1);
    });

    it("takes its entry out when closed another way", async () => {
        const graph = layer();
        expect(modalHistoryDepth()).toBe(1);
        graph.rerender({ open: false });
        await settle();
        expect(modalHistoryDepth()).toBe(0);
        expect(graph.onClose).not.toHaveBeenCalled();
    });

    it("two layers closing at once go back two steps, not three", async () => {
        const go = vi.spyOn(window.history, "go");
        const graph = layer();
        const milestone = layer();
        milestone.unmount();
        graph.unmount();
        await settle();
        await settle();
        expect(go.mock.calls).toEqual([[-1], [-1]]);
        expect(modalHistoryDepth()).toBe(0);
        go.mockRestore();
    });

    // The graph is unmounted by the preview page that replaced its host: that page must stay.
    it("leaves a page opened over it in place, and Back skips the gone dialog", async () => {
        let shown: unknown = null;
        subscribeModalHistory("preview", (page) => (shown = page));
        pushModalPage("preview", "B");
        const graph = layer();
        pushModalPage("preview", "C");
        const go = vi.spyOn(window.history, "go");
        graph.unmount();
        await settle();
        expect(go).not.toHaveBeenCalled();
        go.mockRestore();

        await goBack();
        await settle();
        expect(shown).toBe("B");
        expect(modalHistoryDepth()).toBe(1);
        window.history.forward();
        await settle();
        await settle();
        expect(shown).toBe("C");
        expect(modalHistoryDepth()).toBe(3);
    });
});
