/** The phone app's editor: the line being written stays above the toolbar (MIP-4030). */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { keepCaretInSight } from "../features/webPart/keepCaretInSight";

const read = (path: string) =>
    readFileSync(join(__dirname, "..", path), "utf8").replace(/\s+/g, " ");

const viewport = new EventTarget();

/** A note's box that scrolls, ending at `bottom`, with the caret's line ending at `lineBottom`. */
const note = (lineBottom: number, bottom = 300) => {
    document.body.innerHTML =
        '<div id="box" style="overflow-y: auto"><div contenteditable="true"><p>words</p></div></div>';
    const box = document.getElementById("box")!;
    const line = box.querySelector("p")!;
    Object.defineProperty(box, "scrollHeight", { value: 2000 });
    Object.defineProperty(box, "clientHeight", { value: bottom });
    box.getBoundingClientRect = () => ({ bottom }) as DOMRect;
    // As on a real page, the line goes up as its box is scrolled.
    line.getBoundingClientRect = () => ({ bottom: lineBottom - box.scrollTop }) as DOMRect;
    window.getSelection()!.collapse(line.firstChild, 2);
    return box;
};

describe("keepCaretInSight", () => {
    let stop: () => void;
    beforeEach(() => {
        vi.useFakeTimers();
        vi.stubGlobal("visualViewport", viewport);
        // jsdom lays nothing out: a range has no boxes, as an empty line has none.
        Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
        stop = keepCaretInSight();
    });
    afterEach(() => {
        stop();
        vi.useRealTimers();
        vi.unstubAllGlobals();
        document.body.innerHTML = "";
    });
    const keyboardChanges = () => {
        viewport.dispatchEvent(new Event("resize"));
        vi.advanceTimersByTime(200);
    };

    it("scrolls a line under the bottom of its box back up, with a little room", () => {
        const box = note(340);
        keyboardChanges();
        expect(box.scrollTop).toBe(48);
    });

    it("scrolls after a tap on a line, with no change of the page's height", () => {
        const box = note(340);
        document.dispatchEvent(new Event("focusin"));
        vi.advanceTimersByTime(200);
        expect(box.scrollTop).toBe(48);
    });

    it("looks again when the box gets its room only after the keyboard is up", () => {
        const box = note(340);
        let room = 300;
        box.getBoundingClientRect = () => ({ bottom: room }) as DOMRect;
        room = 400;
        document.dispatchEvent(new Event("selectionchange"));
        vi.advanceTimersByTime(200);
        expect(box.scrollTop).toBe(0);
        room = 300;
        vi.advanceTimersByTime(800);
        expect(box.scrollTop).toBe(48);
    });

    it("leaves a line that is in sight where it is", () => {
        const box = note(200);
        keyboardChanges();
        expect(box.scrollTop).toBe(0);
    });

    it("scrolls nothing when nobody is writing", () => {
        const box = note(340);
        box.firstElementChild!.setAttribute("contenteditable", "false");
        keyboardChanges();
        expect(box.scrollTop).toBe(0);
    });

    it("stops with the page", () => {
        const box = note(340);
        stop();
        keyboardChanges();
        expect(box.scrollTop).toBe(0);
    });
});

describe("the room for the editor's toolbar", () => {
    it("is taken, while the bar is there, by both boxes that make room for the keyboard", () => {
        const css = read("features/webPart/webPartControls.css");
        const bar = ":root[data-web-part]:has(.bn-mobile-formatting-toolbar)";
        const room = "calc(var(--keyboard-inset) + 46px)";
        expect(css).toContain(
            `${bar} { --mobile-bottom-inset: ${room}; --app-screen-bottom-inset: ${room}; }`
        );
        expect(css).toContain(`${bar} :has(> .mobile-overlay-bar) { padding-bottom: ${room}; }`);
        expect(css).toContain(
            ":root[data-web-part] .bn-mobile-formatting-toolbar { padding-bottom: 0; }"
        );
    });
});
