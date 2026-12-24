/**
 * What the server is told about "in Genos now", and how many requests that takes (MIP-3654).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    BEAT_MS,
    HIDDEN_MS,
    LEFT_MS,
    LOOK_MS,
    startPresenceReporter,
    type PresenceReporter,
} from "../services/notifications/presenceReporter";
import { isWindowInUse } from "../services/notifications/windowInUse";

let visibility: DocumentVisibilityState = "visible";
let focus = true;
let sent: string[] = [];
let reporter: PresenceReporter;

const start = () => {
    reporter = startPresenceReporter({
        beat: (surface) => sent.push(`beat ${surface}`.trim()),
        withdraw: () => sent.push("withdraw"),
    });
};
const leave = () => {
    focus = false;
    window.dispatchEvent(new Event("blur"));
};
const comeBack = () => {
    focus = true;
    window.dispatchEvent(new Event("focus"));
};
const setVisible = (value: DocumentVisibilityState) => {
    visibility = value;
    document.dispatchEvent(new Event("visibilitychange"));
};
const phone = () =>
    vi
        .spyOn(window, "matchMedia")
        .mockImplementation(
            (query) => ({ matches: query === "(pointer: coarse)" }) as MediaQueryList
        );

beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    visibility = "visible";
    focus = true;
    sent = [];
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
    vi.spyOn(document, "hasFocus").mockImplementation(() => focus);
});
afterEach(() => {
    reporter?.stop();
    vi.restoreAllMocks();
    vi.useRealTimers();
});

describe("in use", () => {
    it("is on screen and focused", () => {
        expect(isWindowInUse()).toBe(true);
        focus = false;
        expect(isWindowInUse()).toBe(false);
        focus = true;
        visibility = "hidden";
        expect(isWindowInUse()).toBe(false);
    });

    it("is on screen, on a phone: nothing changes there", () => {
        phone();
        focus = false;
        expect(isWindowInUse()).toBe(true);
    });
});

describe("requests", () => {
    it("beats at once and every 45 seconds, as before", () => {
        start();
        vi.advanceTimersByTime(2 * BEAT_MS);
        expect(sent).toEqual(["beat", "beat", "beat"]);
    });

    it("sends nothing for ten quick switches to another window and back", () => {
        start();
        for (let i = 0; i < 10; i++) {
            leave();
            vi.advanceTimersByTime(LEFT_MS - 1000);
            comeBack();
            vi.advanceTimersByTime(500);
        }
        expect(sent).toEqual(["beat"]);
    });

    it("sends one when the person stays away, and one when they return", () => {
        start();
        leave();
        vi.advanceTimersByTime(BEAT_MS * 4);
        expect(sent).toEqual(["beat", "withdraw"]);
        comeBack();
        expect(sent).toEqual(["beat", "withdraw", "beat"]);
    });

    it("withdraws a hidden tab almost at once", () => {
        start();
        setVisible("hidden");
        vi.advanceTimersByTime(HIDDEN_MS);
        expect(sent).toEqual(["beat", "withdraw"]);
    });

    it("withdraws at once on a phone, whose page may be frozen next", () => {
        phone();
        start();
        setVisible("hidden");
        expect(sent).toEqual(["beat", "withdraw"]);
    });

    it("withdraws at once when the page is closed", () => {
        start();
        window.dispatchEvent(new Event("pagehide"));
        expect(sent).toEqual(["beat", "withdraw"]);
    });

    it("notices without an event: from a frame of the page to another program", () => {
        start();
        window.dispatchEvent(new Event("blur")); // into the frame: the page keeps the focus
        focus = false; // on to another program: no event
        vi.advanceTimersByTime(LOOK_MS + LEFT_MS);
        expect(sent).toEqual(["beat", "withdraw"]);
    });

    it("tells of another chat at once, but not from a window that is not in use", () => {
        start();
        reporter.setSurface("channel:c1");
        expect(sent).toEqual(["beat", "beat channel:c1"]);
        leave();
        reporter.setSurface("channel:c2");
        expect(sent).toHaveLength(2);
        comeBack();
        expect(sent.at(-1)).toBe("beat channel:c2");
    });
});

describe("the page knows when the server sends no push", () => {
    it("from the moment it is left until that is withdrawn", () => {
        start();
        expect(reporter.serverHoldsPush()).toBe(false);
        leave();
        expect(reporter.serverHoldsPush()).toBe(true);
        vi.advanceTimersByTime(LEFT_MS);
        expect(reporter.serverHoldsPush()).toBe(false);
    });
});

describe("another Genos window of the same browser", () => {
    const otherTakesOver = () =>
        localStorage.setItem(
            "genos.windowInUse",
            JSON.stringify({ id: "other", at: Date.now(), inUse: true })
        );

    it("keeps the beat it sent: this one withdraws nothing", () => {
        start();
        leave();
        otherTakesOver();
        vi.advanceTimersByTime(LEFT_MS);
        expect(sent).toEqual(["beat"]);
    });

    it("is replaced by a beat when this one is used again", () => {
        start();
        leave();
        otherTakesOver();
        comeBack();
        expect(sent).toEqual(["beat", "beat"]);
    });
});
