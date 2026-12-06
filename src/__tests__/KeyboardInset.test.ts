/**
 * `--keyboard-inset` is the only thing that knows the on-screen keyboard
 * exists.
 *
 * On iOS the keyboard does not resize the layout viewport — `innerHeight`,
 * `100vh` and `100dvh` are all unchanged while it's up. So a composer at
 * the bottom of a full-height shell sits behind it, and no amount of CSS
 * can work that out alone. These pin the arithmetic that replaces the
 * signal the platform doesn't give us.
 */

import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { KEYBOARD_OPEN_ATTR, useKeyboardInset } from "../hooks/common/useKeyboardInset";

type Listener = () => void;

class FakeVisualViewport {
    height: number;
    offsetTop = 0;
    private listeners = new Map<string, Set<Listener>>();

    constructor(height: number) {
        this.height = height;
    }
    addEventListener(type: string, fn: Listener) {
        if (!this.listeners.has(type)) this.listeners.set(type, new Set());
        this.listeners.get(type)!.add(fn);
    }
    removeEventListener(type: string, fn: Listener) {
        this.listeners.get(type)?.delete(fn);
    }
    emit(type: string) {
        this.listeners.get(type)?.forEach((fn) => fn());
    }
    /** Simulate the keyboard covering `px` of the screen. */
    coverBy(px: number) {
        this.height = window.innerHeight - px;
        this.emit("resize");
    }
}

const readInset = () => document.documentElement.style.getPropertyValue("--keyboard-inset");

let vv: FakeVisualViewport;

beforeEach(() => {
    window.innerHeight = 800;
    vv = new FakeVisualViewport(800);
    Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
});

afterEach(() => {
    document.documentElement.style.removeProperty("--keyboard-inset");
    document.documentElement.removeAttribute(KEYBOARD_OPEN_ATTR);
});

describe("useKeyboardInset", () => {
    it("reports 0 when no keyboard is up", () => {
        renderHook(() => useKeyboardInset());
        expect(readInset()).toBe("0px");
    });

    it("reports the covered height when the keyboard opens", () => {
        renderHook(() => useKeyboardInset());
        vv.coverBy(320);
        expect(readInset()).toBe("320px");
    });

    it("returns to 0 when the keyboard closes", () => {
        renderHook(() => useKeyboardInset());
        vv.coverBy(320);
        vv.coverBy(0);
        expect(readInset()).toBe("0px");
    });

    it("accounts for a shifted visual viewport", () => {
        // iOS scrolls the visual viewport under the layout viewport while
        // the keyboard animates. Ignoring offsetTop reads that shift as
        // extra keyboard and over-shrinks the layout.
        renderHook(() => useKeyboardInset());
        vv.height = 500;
        vv.offsetTop = 100;
        vv.emit("scroll");
        // 800 - (500 + 100) = 200 covered, not 300.
        expect(readInset()).toBe("200px");
    });

    it("treats sub-pixel rounding as no keyboard", () => {
        renderHook(() => useKeyboardInset());
        vv.height = 799.5;
        vv.emit("resize");
        expect(readInset()).toBe("0px");
    });

    it("marks <html> keyboard-open for a real keyboard, not for a collapsing toolbar", () => {
        const root = document.documentElement;
        renderHook(() => useKeyboardInset());
        vv.coverBy(80);
        expect(root.hasAttribute(KEYBOARD_OPEN_ATTR)).toBe(false);
        vv.coverBy(320);
        expect(root.hasAttribute(KEYBOARD_OPEN_ATTR)).toBe(true);
        vv.coverBy(0);
        expect(root.hasAttribute(KEYBOARD_OPEN_ATTR)).toBe(false);
    });

    it("cleans the variable up on unmount", () => {
        const { unmount } = renderHook(() => useKeyboardInset());
        vv.coverBy(320);
        unmount();
        expect(readInset()).toBe("");
        expect(document.documentElement.hasAttribute(KEYBOARD_OPEN_ATTR)).toBe(false);
    });

    it("does nothing when visualViewport is unavailable", () => {
        Object.defineProperty(window, "visualViewport", {
            value: undefined,
            configurable: true,
        });
        expect(() => renderHook(() => useKeyboardInset())).not.toThrow();
        expect(readInset()).toBe("");
    });
});

describe("useKeyboardInset: focus signal (iOS: the keyboard overlays the page)", () => {
    const root = document.documentElement;
    const open = () => root.hasAttribute(KEYBOARD_OPEN_ATTR);
    const flushFrame = () => act(() => void vi.advanceTimersToNextFrame());
    const mk = (html: string) => {
        const host = document.createElement("div");
        host.innerHTML = html;
        document.body.appendChild(host);
        return host;
    };
    let host: HTMLElement;
    let phone = true;

    beforeEach(() => {
        vi.useFakeTimers();
        phone = true;
        window.matchMedia = ((q: string) => ({
            matches: phone,
            media: q,
            addEventListener() {},
            removeEventListener() {},
        })) as unknown as typeof window.matchMedia;
        host = mk(
            `<input id="a" type="text"><textarea id="b"></textarea><input id="c" type="checkbox">` +
                `<select id="s"><option>x</option></select><div id="ce" contenteditable="true" tabindex="0"></div>` +
                `<button id="btn">x</button>`
        );
        // Plain visualViewport that never shrinks: what iOS can report.
        vv.height = 800;
    });
    afterEach(() => {
        vi.useRealTimers();
        host.remove();
        // @ts-expect-error test cleanup
        delete window.matchMedia;
    });
    const el = (id: string) => host.querySelector<HTMLElement>("#" + id)!;

    it("hides the bar on focusing a text field even when visualViewport does not move", () => {
        renderHook(() => useKeyboardInset());
        act(() => el("a").focus());
        expect(open()).toBe(true);
    });

    it("covers textarea and contenteditable", () => {
        renderHook(() => useKeyboardInset());
        act(() => el("b").focus());
        expect(open()).toBe(true);
        act(() => el("ce").focus());
        flushFrame();
        expect(open()).toBe(true);
    });

    it("keeps the bar for checkbox, select and button", () => {
        renderHook(() => useKeyboardInset());
        for (const id of ["c", "s", "btn"]) {
            act(() => el(id).focus());
            flushFrame();
            expect(open()).toBe(false);
        }
    });

    it("does not flicker when focus moves between two fields", () => {
        renderHook(() => useKeyboardInset());
        act(() => el("a").focus());
        act(() => el("b").focus()); // focusout then focusin, same frame
        expect(open()).toBe(true);
        flushFrame();
        expect(open()).toBe(true);
    });

    it("brings the bar back on blur to the body", () => {
        renderHook(() => useKeyboardInset());
        act(() => el("a").focus());
        act(() => el("a").blur());
        flushFrame();
        expect(open()).toBe(false);
    });

    it("brings the bar back when focus moves to a non-typing control", () => {
        renderHook(() => useKeyboardInset());
        act(() => el("a").focus());
        act(() => el("btn").focus());
        flushFrame();
        expect(open()).toBe(false);
    });

    it("brings the bar back on a route change while focus is lost", () => {
        const { rerender } = renderHook(({ k }) => useKeyboardInset(k), {
            initialProps: { k: "/a" },
        });
        act(() => el("a").focus());
        el("a").remove(); // the screen unmounts with its field; no blur event in some engines
        expect(open()).toBe(true);
        rerender({ k: "/b" });
        expect(open()).toBe(false);
    });

    it("brings the bar back on visibilitychange to hidden and on pagehide", () => {
        renderHook(() => useKeyboardInset());
        act(() => el("a").focus());
        Object.defineProperty(document, "visibilityState", {
            value: "hidden",
            configurable: true,
        });
        act(() => void document.dispatchEvent(new Event("visibilitychange")));
        expect(open()).toBe(false);
        Object.defineProperty(document, "visibilityState", {
            value: "visible",
            configurable: true,
        });
        act(() => el("b").focus());
        expect(open()).toBe(true);
        act(() => void window.dispatchEvent(new Event("pagehide")));
        expect(open()).toBe(false);
    });

    it("ignores focus on a wide or non-touch screen", () => {
        phone = false;
        renderHook(() => useKeyboardInset());
        act(() => el("a").focus());
        expect(open()).toBe(false);
    });

    it("clears when the visual viewport grows back to full height while focus stays", () => {
        renderHook(() => useKeyboardInset());
        act(() => el("a").focus());
        vv.coverBy(320);
        expect(open()).toBe(true);
        vv.coverBy(0); // iOS 'Done': keyboard gone, field still focused
        expect(open()).toBe(false);
    });

    it("works without visualViewport", () => {
        Object.defineProperty(window, "visualViewport", { value: undefined, configurable: true });
        renderHook(() => useKeyboardInset());
        act(() => el("a").focus());
        expect(open()).toBe(true);
    });
});
