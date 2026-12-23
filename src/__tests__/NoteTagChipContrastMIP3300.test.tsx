/**
 * MIP-3300: a note tag chip is 10 px text on a palette fill. The picker stores white or black by a
 * luminance cut (`getContrastTextColor`), which leaves 13 of the palette's colours under WCAG AA
 * 4.5:1 (Green 2.4:1). Note tag chips now pick black or white by contrast, whatever text colour was
 * stored; the stored colours are not touched.
 */

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { NoteTagChip } from "../features/notes/tags/NoteTagChip";
import { noteTagChipSx } from "../features/notes/tags/noteTagChipSx";
import { BASE_COLORS } from "../features/tasks/components/contents/base/sub/tagColorPalette";
import {
    contrastRatio,
    getContrastTextColor,
    readableTextColor,
} from "../features/tasks/utils/contrastTextColor";

const ratioOf = (text: string, bg: string) =>
    contrastRatio(text === "black" ? "#000000" : "#ffffff", bg);

describe("readableTextColor", () => {
    it.each(BASE_COLORS.map((c) => [c.name, c.value]))(
        "%s (%s) reads at 4.5:1 or more",
        (_n, v) => {
            expect(ratioOf(readableTextColor(v), v)).toBeGreaterThanOrEqual(4.5);
        }
    );

    it("takes the better of black and white, and accepts short hex", () => {
        expect(readableTextColor("#1dc200")).toBe("black");
        expect(readableTextColor("#000080")).toBe("white");
        expect(readableTextColor("#fff")).toBe("black");
    });

    it("falls back to white on a value it cannot read", () => {
        expect(readableTextColor("not-a-colour")).toBe("white");
    });
});

describe("the old stored rule, for the record", () => {
    it("leaves palette colours under 4.5:1 (the failing case this task fixes)", () => {
        const failing = BASE_COLORS.filter(
            (c) => ratioOf(getContrastTextColor(c.value), c.value) < 4.5
        );
        expect(failing.map((c) => c.name)).toContain("Green");
        expect(failing.length).toBeGreaterThan(5);
    });
});

describe("a note tag chip", () => {
    it("ignores a stored white that fails and uses the readable colour", () => {
        const sx = noteTagChipSx({ color: "#1dc200", textColor: "white" }, "sm");
        expect(sx.color).toBe("black");
        expect(sx.backgroundColor).toBe("#1dc200");
    });

    it("draws every chip through the helper", () => {
        const { container } = render(
            <NoteTagChip tag={{ name: "Go", color: "#1dc200", textColor: "white" }} />
        );
        const chip = container.querySelector("[data-note-tag]") as HTMLElement;
        expect(getComputedStyle(chip).color).toMatch(/black|rgb\(0, 0, 0\)/);
    });
});
