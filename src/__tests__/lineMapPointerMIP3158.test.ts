/**
 * Where the pointer is on the Line map (MIP-3158): the day under the cursor, and how fast the map
 * scrolls near its edge. The maths must hold with the map scrolled, the dialog anywhere on the
 * screen, the map drawn smaller or larger than its own pixels, and time running right to left.
 */
import { describe, expect, it } from "vitest";

import {
    dayAtPointer,
    dayAtX,
    edgePush,
    rulerDay,
    rulerX,
    xOfDay,
    type Axis,
    type Ruler,
} from "../features/tasks/diagram/utils/lineMapGeometry";

const axis = (rtl = false): Axis => ({
    firstDay: 100,
    lastDay: 130,
    dayPx: 40,
    width: 1272,
    weekly: false,
    rtl,
});

describe("the day under the pointer", () => {
    it.each([false, true])("is the inverse of the x of a day (rtl: %s)", (rtl) => {
        for (const day of [100, 107.25, 129.9])
            expect(dayAtX(axis(rtl), xOfDay(axis(rtl), day))).toBeCloseTo(day);
    });

    /** The screen x where `day` is drawn, for a map box at `left` drawn `scale` times its size. */
    const screenX = (a: Axis, day: number, left: number, scale: number) =>
        left + xOfDay(a, day) * scale;

    it.each([
        ["at the top left", 0, 1],
        ["in a centred dialog", 43.2, 1],
        ["scrolled sideways", 43.2 - 500, 1],
        ["scaled down", 43.2 - 120, 0.8],
        ["scaled up", -300, 1.25],
    ])("is right %s", (_name, left, scale) => {
        for (const rtl of [false, true]) {
            const a = axis(rtl);
            const box = { left, width: a.width * scale };
            for (const day of [103, 111.5, 128])
                expect(dayAtPointer(a, box, screenX(a, day, left, scale))).toBeCloseTo(day);
        }
    });

    it("moves one pixel for each pixel, never a day at a time", () => {
        const a = axis();
        const box = { left: -200, width: a.width };
        for (let x = 300; x < 420; x++) {
            const drawn = box.left + xOfDay(a, dayAtPointer(a, box, x));
            expect(drawn).toBeCloseTo(x);
        }
    });

    it("works before the box is laid out", () => {
        expect(dayAtPointer(axis(), { left: 0, width: 0 }, xOfDay(axis(), 110))).toBeCloseTo(110);
    });
});

describe("the push at the edge of the map", () => {
    const view = { left: 50, right: 1050 };

    it("is zero away from the edges and grows towards them", () => {
        expect(edgePush(500, 400, view)).toBe(0);
        const near = edgePush(1020, 400, view);
        const nearer = edgePush(1040, 400, view);
        expect(near).toBeGreaterThan(0);
        expect(nearer).toBeGreaterThan(near);
        expect(edgePush(1050, 400, view)).toBe(1);
        expect(edgePush(2000, 400, view)).toBe(1);
        expect(edgePush(50, 400, view)).toBe(-1);
    });

    it("is gentle where the zone begins", () => {
        expect(edgePush(1020, 400, view)).toBeLessThan(0.1);
    });

    it("stays still for a dot picked up next to the edge, until it is pulled further out", () => {
        expect(edgePush(1030, 1030, view)).toBe(0);
        expect(edgePush(1025, 1030, view)).toBe(0);
        expect(edgePush(1045, 1030, view)).toBeGreaterThan(0);
        expect(edgePush(70, 70, view)).toBe(0);
        expect(edgePush(55, 70, view)).toBeLessThan(0);
    });
});

describe("the ruler over a held row of the phone list", () => {
    const ruler: Ruler = { day: 200, x: 150, width: 366, slid: 0 };

    it.each([false, true])("starts under the finger and follows it (rtl: %s)", (rtl) => {
        expect(rulerX(ruler, 200, rtl)).toBe(150);
        for (const x of [20, 151, 333]) {
            expect(rulerX(ruler, rulerDay(ruler, x, rtl), rtl)).toBeCloseTo(x);
            const slid = { ...ruler, slid: 70 };
            expect(rulerX(slid, rulerDay(slid, x, rtl), rtl)).toBeCloseTo(x);
        }
    });

    it("has later days to the right, or to the left in Arabic, and more of them once slid", () => {
        expect(rulerDay(ruler, 174, false)).toBe(201);
        expect(rulerDay(ruler, 174, true)).toBe(199);
        expect(rulerDay({ ...ruler, slid: 48 }, 174, false)).toBe(203);
    });
});
