/**
 * Moving a line end with a finger (MIP-3170). React Flow starts that move from a mouse
 * press only, so a touch on a line's grip is passed on to the grip as one.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { listenForTouchLineMove } from "../features/tasks/diagram/utils/touchLineMove";

/** Two lines: "a" has grips at x=100 and x=150, "b" at x=100 and x=300. */
const DOM = `
    <div id="legend"></div>
    <div class="react-flow__pane" id="pane">
        <div class="react-flow__node"><span id="card"></span></div>
        <svg class="react-flow__edge" id="a">
            <circle class="react-flow__edgeupdater" id="a-source" data-x="100" />
            <circle class="react-flow__edgeupdater" id="a-target" data-x="150" />
        </svg>
        <svg class="react-flow__edge" id="b">
            <circle class="react-flow__edgeupdater" id="b-source" data-x="100" />
            <circle class="react-flow__edgeupdater" id="b-target" data-x="300" />
        </svg>
    </div>`;

let canvas: HTMLElement;
let stop: () => void;
let pressed: string[];
const panned = vi.fn();

const el = (id: string) => canvas.querySelector(`#${id}`) as Element;

/** `under` is what lies at the point, which jsdom cannot work out. */
const touch = (id: string, x: number, y = 0, fingers = 1, under = id) => {
    document.elementFromPoint = () => el(under);
    const event = new Event("touchstart", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "touches", {
        value: Array.from({ length: fingers }, () => ({ clientX: x, clientY: y })),
    });
    el(id).dispatchEvent(event);
};

const fingerOn = (target: Element, type: string, x: number) => {
    const event = new Event(type, { bubbles: true });
    const finger = { clientX: x, clientY: 0 };
    Object.defineProperty(event, "touches", { value: type === "touchmove" ? [finger] : [] });
    Object.defineProperty(event, "changedTouches", { value: [finger] });
    target.dispatchEvent(event);
};

beforeEach(() => {
    canvas = document.createElement("div");
    canvas.innerHTML = DOM;
    document.body.appendChild(canvas);
    canvas.querySelectorAll("circle").forEach((grip) => {
        const x = Number(grip.getAttribute("data-x"));
        grip.getBoundingClientRect = () => new DOMRect(x - 10, -10, 20, 20);
    });
    pressed = [];
    canvas.addEventListener("mousedown", (e) => {
        pressed.push(`${(e.target as Element).id} ${e.button} ${e.clientX},${e.clientY}`);
    });
    // Stands for the canvas pan, which React Flow hangs on the pane.
    el("pane").addEventListener("touchstart", panned);
    stop = listenForTouchLineMove(canvas);
    panned.mockClear();
});

afterEach(() => {
    stop();
    canvas.remove();
});

describe("listenForTouchLineMove", () => {
    it("presses the grip a finger lands on, and the canvas does not pan", () => {
        touch("b-target", 303, 2);

        expect(pressed).toEqual(["b-target 0 303,2"]);
        expect(panned).not.toHaveBeenCalled();
    });

    it("gives the selected line a finger-sized grip, on the nearer end", () => {
        el("a").classList.add("selected");

        touch("pane", 168, 8);
        touch("pane", 85);

        expect(pressed).toEqual(["a-target 0 168,8", "a-source 0 85,0"]);
    });

    it("prefers the selected line where two ends lie on each other", () => {
        el("a").classList.add("selected");

        touch("b-source", 100);

        expect(pressed).toEqual(["a-source 0 100,0"]);
    });

    it("leaves the canvas alone away from a grip", () => {
        el("a").classList.add("selected");

        touch("pane", 200);

        expect(pressed).toEqual([]);
        expect(panned).toHaveBeenCalledTimes(1);
    });

    it("leaves a line that is not selected its own small grip only", () => {
        touch("pane", 316);

        expect(pressed).toEqual([]);
    });

    it("leaves a touch on a card to the card, even next to a grip", () => {
        el("a").classList.add("selected");

        touch("card", 150);

        expect(pressed).toEqual([]);
    });

    it("leaves what lies over the canvas alone, such as the legend or a message", () => {
        el("a").classList.add("selected");

        touch("legend", 150);

        expect(pressed).toEqual([]);
    });

    it("goes by what is under the finger when the browser hands the touch to a card", () => {
        el("a").classList.add("selected");

        touch("card", 150, 14, 1, "pane");

        expect(pressed).toEqual(["a-target 0 150,14"]);
    });

    it("ignores a second finger", () => {
        touch("b-target", 300, 0, 2);

        expect(pressed).toEqual([]);
    });

    // React Flow takes the line off the canvas while it moves, and the browser keeps
    // sending the touch to what it started on.
    it("passes the finger on once what it touched has been removed", () => {
        el("a").classList.add("selected");
        touch("pane", 150);
        const heard: string[] = [];
        for (const type of ["mousemove", "mouseup"] as const) {
            document.addEventListener(type, hear);
        }
        function hear(e: MouseEvent) {
            heard.push(`${e.type} ${e.clientX},${e.clientY}`);
        }
        const pane = el("pane");

        fingerOn(pane, "touchmove", 160);
        expect(heard).toEqual([]);
        pane.remove();
        fingerOn(pane, "touchmove", 170);
        fingerOn(pane, "touchend", 180);
        fingerOn(pane, "touchmove", 190);

        expect(heard).toEqual(["mousemove 170,0", "mouseup 180,0"]);
        document.removeEventListener("mousemove", hear);
        document.removeEventListener("mouseup", hear);
    });

    it.each(["touchcancel", "a second finger"])("drops the move on %s", (cause) => {
        touch("b-target", 300);
        const heard: string[] = [];
        const hear = (e: MouseEvent) => heard.push(`${e.type} ${e.clientX < -1000}`);
        document.addEventListener("mousemove", hear);
        document.addEventListener("mouseup", hear);

        if (cause === "touchcancel") fingerOn(el("b-target"), "touchcancel", 300);
        else touch("pane", 200, 0, 2);

        // Released far from every dot, so nothing is joined.
        expect(heard).toEqual(["mousemove true", "mouseup true"]);
        document.removeEventListener("mousemove", hear);
        document.removeEventListener("mouseup", hear);
    });

    it("stops listening when the canvas goes away", () => {
        stop();

        touch("b-target", 300);

        expect(pressed).toEqual([]);
    });
});
