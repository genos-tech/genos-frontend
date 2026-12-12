/**
 * The second preview layer (MIP-3180): a task opened from a task graph that is inside a preview
 * opens over it, and each preview says it closed only when it was open.
 */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { onNextInput, onUrlLinkModalClosed } from "../hooks/common/urlLinkModalEvents";
import { useUrlLinkModalState } from "../hooks/common/useUrlLinkModalState";

describe("two previews, one over the other", () => {
    it("closes the upper one and leaves the one under it up", () => {
        const closed = vi.fn();
        const stop = onUrlLinkModalClosed(closed);
        const navigate = vi.fn();
        const { result } = renderHook(() => ({
            under: useUrlLinkModalState({ navigate }),
            over: useUrlLinkModalState({ navigate, historyOwner: "url-link-modal-over" }),
        }));
        act(() => void result.current.under.openModalByHref("/workspace/tasks/project/1/task/4"));
        act(() => void result.current.over.openModalByHref("/workspace/tasks/project/1/task/9"));
        act(() => result.current.over.closeModal());
        expect(result.current.over.target).toBeNull();
        expect(result.current.under.target).not.toBeNull();
        expect(closed).toHaveBeenCalledTimes(1);
        // Closing what is closed tells nobody.
        act(() => result.current.over.closeModal());
        expect(closed).toHaveBeenCalledTimes(1);
        stop();
    });

    it("hears the next press or key once, unless taken back", () => {
        const heard = vi.fn();
        onNextInput(heard);
        document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
        document.body.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
        expect(heard).toHaveBeenCalledTimes(1);
        onNextInput(heard)();
        document.body.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
        expect(heard).toHaveBeenCalledTimes(1);
    });
});
