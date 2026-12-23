import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    requestSidebarReveal,
    resetSidebarRevealForTests,
    REVEAL_FLASH_MS,
} from "../features/notes/common/utils/sidebarReveal";

describe("requestSidebarReveal", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        resetSidebarRevealForTests();
        document.body.innerHTML = "";
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it("scrolls the deepest group that exists to the middle", () => {
        document.body.innerHTML = '<div data-note-group-key="project-1"></div>';
        const el = document.querySelector("[data-note-group-key]") as HTMLElement;
        el.scrollIntoView = vi.fn();
        requestSidebarReveal({ space: 2, groupKeys: ["project-1", "project-1-task-5"] });
        vi.advanceTimersByTime(250);
        expect(el.scrollIntoView).toHaveBeenCalledWith(
            expect.objectContaining({ block: "center" })
        );
    });

    it("does not scroll when only the space is asked for", () => {
        document.body.innerHTML = '<div data-note-group-key="project-1"></div>';
        const el = document.querySelector("[data-note-group-key]") as HTMLElement;
        el.scrollIntoView = vi.fn();
        requestSidebarReveal({ space: 1, groupKeys: [] });
        vi.advanceTimersByTime(500);
        expect(el.scrollIntoView).not.toHaveBeenCalled();
    });

    it("clears the flash after its time", () => {
        requestSidebarReveal({ space: 3, groupKeys: ["chat-2-7"] });
        // No throw and the timer is pending until the flash time has passed.
        expect(vi.getTimerCount()).toBeGreaterThan(0);
        vi.advanceTimersByTime(REVEAL_FLASH_MS + 10);
        expect(vi.getTimerCount()).toBe(0);
    });
});
