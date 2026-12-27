/**
 * What the server is told about "in Genos now", and how many requests that takes (MIP-3654), also
 * when the person walked away from the computer (MIP-4123).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { resetCallState, setCallState } from "../features/huddle/callStore";
import type { Call } from "../features/huddle/types";
import {
    AWAY_MS,
    BEAT_MS,
    HIDDEN_MS,
    LEFT_MS,
    LOOK_MS,
    startPresenceReporter,
    type PresenceReporter,
} from "../services/notifications/presenceReporter";
import { isWindowInUse, somebodyIsHere } from "../services/notifications/windowInUse";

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

    it("tells of another team at once, and withdraws when the person leaves as it opens", () => {
        reporter = startPresenceReporter({
            beat: (_surface, teamId) => sent.push(`beat ${teamId}`),
            withdraw: () => sent.push("withdraw"),
            teamId: "home",
        });
        reporter.setTeam("other");
        expect(sent).toEqual(["beat home", "beat other"]);
        leave();
        reporter.setTeam("home");
        expect(sent).toHaveLength(2);
        vi.advanceTimersByTime(LEFT_MS);
        expect(sent.at(-1)).toBe("withdraw");
        comeBack();
        expect(sent.at(-1)).toBe("beat home");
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

describe("a computer that nobody is at (MIP-4123)", () => {
    const moveMouse = (screenX: number, screenY = 0) =>
        window.dispatchEvent(new MouseEvent("pointermove", { screenX, screenY }));
    const walkAway = () => {
        vi.advanceTimersByTime(AWAY_MS + LEFT_MS + LOOK_MS);
        expect(sent.at(-1)).toBe("withdraw");
        sent = [];
    };
    const playing = (props: Partial<Record<"paused" | "ended" | "srcObject", unknown>>) => {
        const video = document.createElement("video");
        const all = { paused: false, ended: false, srcObject: null, ...props };
        for (const [name, value] of Object.entries(all)) {
            Object.defineProperty(video, name, { value, configurable: true });
        }
        document.body.append(video);
        return video;
    };

    afterEach(() => {
        document.body.innerHTML = "";
        resetCallState();
        Reflect.deleteProperty(navigator, "userActivation");
    });

    it("is left after 3 minutes without a key or the mouse", () => {
        start();
        vi.advanceTimersByTime(AWAY_MS - LOOK_MS);
        expect(sent).not.toContain("withdraw");
        vi.advanceTimersByTime(LOOK_MS + LEFT_MS);
        expect(sent.at(-1)).toBe("withdraw");
        const requests = sent.length;
        vi.advanceTimersByTime(AWAY_MS * 10);
        expect(sent).toHaveLength(requests);
    });

    it.each(["keydown", "pointerdown", "pointermove", "wheel", "touchstart", "touchmove"])(
        "is in use again at the first %s",
        (type) => {
            start();
            walkAway();
            window.dispatchEvent(new MouseEvent(type, { screenX: 5 }));
            expect(sent).toEqual(["beat"]);
        }
    );

    it("sends no request for each movement", () => {
        start();
        for (let i = 0; i < 100; i++) moveMouse(i);
        expect(sent).toEqual(["beat"]);
        walkAway();
        for (let i = 200; i < 300; i++) moveMouse(i);
        expect(sent).toEqual(["beat"]);
    });

    it("stays in use while the person does something now and then", () => {
        start();
        for (let i = 0; i < 5; i++) {
            vi.advanceTimersByTime(AWAY_MS - 10_000);
            window.dispatchEvent(new Event("wheel"));
        }
        expect(sent).not.toContain("withdraw");
    });

    it("hears a key that a component keeps to itself", () => {
        start();
        walkAway();
        const field = document.body.appendChild(document.createElement("input"));
        field.addEventListener("keydown", (event) => event.stopPropagation());
        field.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true }));
        expect(sent).toEqual(["beat"]);
    });

    it("does not take a mouse that lies still for a movement", () => {
        start();
        moveMouse(10, 20);
        walkAway();
        moveMouse(10, 20);
        expect(sent).toEqual([]);
        moveMouse(11, 20);
        expect(sent).toEqual(["beat"]);
    });

    it("does not take a chat that scrolls by itself for the person", () => {
        start();
        walkAway();
        window.dispatchEvent(new Event("scroll"));
        document.body.dispatchEvent(new Event("scroll"));
        expect(sent).toEqual([]);
    });

    it("counts a return to the window as something the person did", () => {
        start();
        walkAway();
        leave();
        vi.advanceTimersByTime(LOOK_MS);
        comeBack();
        expect(sent).toEqual(["beat"]);
        vi.advanceTimersByTime(AWAY_MS - LOOK_MS);
        expect(sent).not.toContain("withdraw");
    });

    it("tells the new chat on return, not before", () => {
        start();
        walkAway();
        reporter.setSurface("channel:c1");
        expect(sent).toEqual([]);
        moveMouse(1);
        expect(sent).toEqual(["beat channel:c1"]);
    });

    it("is not in use for the rest of the page either, so that it raises cards", () => {
        start();
        vi.advanceTimersByTime(AWAY_MS);
        expect(isWindowInUse()).toBe(false);
        expect(reporter.serverHoldsPush()).toBe(true);
        vi.advanceTimersByTime(LEFT_MS);
        expect(reporter.serverHoldsPush()).toBe(false);
        moveMouse(1);
        expect(isWindowInUse()).toBe(true);
    });

    it("leaves nothing behind for the page once it is stopped", () => {
        start();
        walkAway();
        reporter.stop();
        expect(isWindowInUse()).toBe(true);
    });

    it("is not left in a huddle, and is 3 minutes after it ends", () => {
        start();
        setCallState({ call: { phase: "connected" } as Call });
        vi.advanceTimersByTime(AWAY_MS * 4);
        expect(sent).not.toContain("withdraw");
        setCallState({ call: null });
        vi.advanceTimersByTime(AWAY_MS - 2 * LOOK_MS);
        expect(sent).not.toContain("withdraw");
        vi.advanceTimersByTime(3 * LOOK_MS + LEFT_MS);
        expect(sent.at(-1)).toBe("withdraw");
    });

    it("is not left while a lost huddle is still retried", () => {
        start();
        setCallState({ call: { phase: "lost", retriesStopped: false } as Call });
        vi.advanceTimersByTime(AWAY_MS * 4);
        expect(sent).not.toContain("withdraw");
    });

    it.each([
        ["moved to another device", { phase: "moved" }],
        ["lost and no longer retried", { phase: "lost", retriesStopped: true }],
    ])("is left when the huddle is %s", (_, call) => {
        start();
        setCallState({ call: call as Call });
        walkAway();
    });

    it("is not left while a video plays", () => {
        start();
        playing({});
        vi.advanceTimersByTime(AWAY_MS * 4);
        expect(sent).not.toContain("withdraw");
    });

    it.each([
        ["a paused video", { paused: true }],
        ["a video that ended", { ended: true }],
        ["a camera preview", { srcObject: {} }],
    ])("is left beside %s", (_, props) => {
        start();
        playing(props);
        walkAway();
    });

    it("is not left after a click inside a frame, which only the browser knows of", () => {
        start();
        vi.advanceTimersByTime(AWAY_MS - LOOK_MS);
        Object.defineProperty(navigator, "userActivation", {
            value: { isActive: true },
            configurable: true,
        });
        vi.advanceTimersByTime(AWAY_MS);
        expect(sent).not.toContain("withdraw");
    });

    it("stays in use while an HTML note says somebody moves over it (MIP-4138)", () => {
        start();
        for (let i = 0; i < 4; i += 1) {
            vi.advanceTimersByTime(AWAY_MS - 10_000);
            somebodyIsHere();
        }
        expect(isWindowInUse()).toBe(true);
        expect(sent).not.toContain("withdraw");
    });

    it("beats at once when the person comes back over an HTML note (MIP-4138)", () => {
        start();
        vi.advanceTimersByTime(AWAY_MS + LEFT_MS + LOOK_MS);
        sent = [];
        somebodyIsHere();
        expect(isWindowInUse()).toBe(true);
        expect(sent).toEqual(["beat"]);
    });

    it("never takes a phone or a tablet for left", () => {
        phone();
        start();
        vi.advanceTimersByTime(AWAY_MS * 4);
        expect(sent).not.toContain("withdraw");
    });

    it("listens to nothing once it is stopped", () => {
        start();
        walkAway();
        reporter.stop();
        moveMouse(1);
        expect(sent).toEqual([]);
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
