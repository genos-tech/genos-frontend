/**
 * Line map names (MIP-3155): a cut name takes the free room beside it, and the links and the date
 * lines leave a gap where a name stands. How it looks is checked by screenshot: jsdom has no
 * layout.
 */
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
    fitLabel,
    growLabels,
    LABEL_GROWN_MAX_PX,
    labelWidth,
    placeLabels,
    type LabelInput,
} from "../features/tasks/diagram/utils/lineMapGeometry";
import { NameGaps } from "../features/tasks/diagram/views/lineMap/NameGaps";

const LONG = "Migrate attachments to the new storage bucket before the launch";

const input = (taskId: number, x: number, full: string, row = 0): LabelInput => ({
    taskId,
    row,
    x,
    full,
    text: fitLabel(full),
    prefer: "above",
});

const grow = (inputs: LabelInput[], width = 2000) => {
    const placed = placeLabels(inputs, width);
    return { placed, grown: growLabels(inputs, placed, width) };
};

const span = (g: { x: number; text: string }) => {
    const half = labelWidth(g.text) / 2;
    return [g.x - half, g.x + half];
};

describe("growLabels", () => {
    it("grows a lone cut name up to the widest, and keeps it on its stop", () => {
        const { grown } = grow([input(1, 800, LONG)]);
        const one = grown.get(1)!;
        expect(one.text).toBe(fitLabel(LONG, LABEL_GROWN_MAX_PX));
        expect(one.x).toBe(800);
        expect(labelWidth(one.text)).toBeLessThanOrEqual(LABEL_GROWN_MAX_PX);
    });

    it("shows the whole name when it fits", () => {
        const full = "Review onboarding copy 3";
        const { grown } = grow([{ ...input(1, 800, full), text: fitLabel(full, 100) }]);
        expect(grown.get(1)!.text).toBe(full);
    });

    it("moves a name near the edge only as far as it has to", () => {
        const { grown } = grow([input(1, 100, LONG)], 1000);
        const [lo, hi] = span(grown.get(1)!);
        expect(lo).toBeCloseTo(2);
        expect(hi).toBeGreaterThan(100);
    });

    it("shares the room between two cut names without overlap, in the same slot", () => {
        const { placed, grown } = grow([input(1, 300, LONG), input(2, 640, LONG)]);
        expect(placed.get(2)!.level).toBe(0);
        const [a, b] = [grown.get(1)!, grown.get(2)!];
        expect(labelWidth(a.text)).toBeGreaterThan(160);
        expect(labelWidth(b.text)).toBeGreaterThan(160);
        expect(span(b)[0] - span(a)[1]).toBeGreaterThanOrEqual(2);
    });

    it("stays cut when the next name is in the way, and keeps every place", () => {
        const inputs = [input(1, 400, LONG), input(2, 556, LONG), input(3, 400, LONG)];
        const { placed, grown } = grow(inputs);
        for (const i of inputs) {
            const { side, level } = grown.get(i.taskId)!;
            expect({ side, level }).toEqual({
                side: placed.get(i.taskId)!.side,
                level: placed.get(i.taskId)!.level,
            });
        }
        expect(span(grown.get(2)!)[0] - span(grown.get(1)!)[1]).toBeGreaterThanOrEqual(2);
    });

    it("gets past a space, which alone gains no width", () => {
        const full = "abcdefghijklmnopqrs tuvwxyz abcdef";
        for (let max = 100; max < 180; max += 1) {
            const { grown } = grow([{ ...input(1, 800, full), text: fitLabel(full, max) }]);
            expect(grown.get(1)!.text, `from ${max}`).toBe(fitLabel(full, LABEL_GROWN_MAX_PX));
        }
    });
});

describe("NameGaps", () => {
    it("cuts out each name's own box", () => {
        const { container } = render(
            <svg>
                <NameGaps
                    height={100}
                    id="gaps"
                    names={[{ key: 7, x: 200, y: 40, text: "Task" }]}
                    width={400}
                />
            </svg>
        );
        const gap = container.querySelector('[data-gap="7"]')!;
        expect(Number(gap.getAttribute("width"))).toBe(labelWidth("Task"));
        expect(Number(gap.getAttribute("x"))).toBe(200 - labelWidth("Task") / 2);
    });
});
