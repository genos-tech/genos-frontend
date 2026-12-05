/**
 * MIP-2725: the note lists are not loaded at boot. `useNoteListsOnDemand` asks for them when an
 * overlay that shows note rows opens, or at the first key or tap where a `#` mention can be typed.
 */
import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useNoteListsOnDemand } from "../hooks/common/useNoteListsOnDemand";

type Props = { ready: boolean; readerOpen: boolean };

const mount = (initial: Partial<Props> = {}) => {
    const ensureNoteLists = vi.fn();
    const view = renderHook(
        (props: Props) => useNoteListsOnDemand({ ensureNoteLists, ...props }),
        { initialProps: { ready: true, readerOpen: false, ...initial } }
    );
    return { ensureNoteLists, ...view };
};

const element = (html: string) => {
    document.body.innerHTML = html;
    return document.body.querySelector("[data-target]")!;
};

const fire = (target: Element, type: "keydown" | "pointerdown") =>
    target.dispatchEvent(new Event(type, { bubbles: true }));

afterEach(() => {
    document.body.innerHTML = "";
});

describe("useNoteListsOnDemand", () => {
    it("asks for nothing by itself, autofocus included", () => {
        const { ensureNoteLists } = mount();
        const box = element("<textarea data-target></textarea>") as HTMLTextAreaElement;
        box.focus();
        expect(ensureNoteLists).not.toHaveBeenCalled();
    });

    it.each([
        ["a key in a textarea", "<textarea data-target></textarea>", "keydown"],
        ["a tap in a textarea", "<textarea data-target></textarea>", "pointerdown"],
        [
            "a key inside a rich editor",
            '<div contenteditable="true"><p data-target></p></div>',
            "keydown",
        ],
    ] as const)("asks on %s", (_name, html, type) => {
        const { ensureNoteLists } = mount();
        fire(element(html), type);
        expect(ensureNoteLists).toHaveBeenCalled();
    });

    it("ignores keys and taps elsewhere", () => {
        const { ensureNoteLists } = mount();
        const button = element("<button data-target></button>");
        fire(button, "keydown");
        fire(button, "pointerdown");
        expect(ensureNoteLists).not.toHaveBeenCalled();
    });

    it("hears a key an editor stops from bubbling", () => {
        const { ensureNoteLists } = mount();
        const box = element("<textarea data-target></textarea>");
        box.addEventListener("keydown", (e) => e.stopPropagation());
        fire(box, "keydown");
        expect(ensureNoteLists).toHaveBeenCalled();
    });

    it("asks when a reader opens", () => {
        const { ensureNoteLists, rerender } = mount();
        rerender({ ready: true, readerOpen: true });
        expect(ensureNoteLists).toHaveBeenCalledTimes(1);
    });

    it("waits for boot to finish", () => {
        const { ensureNoteLists, rerender } = mount({ ready: false, readerOpen: true });
        fire(element("<textarea data-target></textarea>"), "keydown");
        expect(ensureNoteLists).not.toHaveBeenCalled();
        rerender({ ready: true, readerOpen: true });
        expect(ensureNoteLists).toHaveBeenCalledTimes(1);
    });

    it("stops listening when unmounted", () => {
        const { ensureNoteLists, unmount } = mount();
        unmount();
        fire(element("<textarea data-target></textarea>"), "keydown");
        expect(ensureNoteLists).not.toHaveBeenCalled();
    });
});
