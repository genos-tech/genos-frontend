/**
 * MIP-3308: folder-tag chips and project-label chips are 10-11 px text on a palette fill, so they
 * need 4.5:1 (WCAG AA, small text). The stored `textColor` (luminance cut) leaves 12 of the 40
 * picker colours under that; these chips now pick black or white by contrast at draw time. Stored
 * colours are untouched. Task tags (`Tag`) are a neutral chip with a colour dot: no text on the
 * fill, nothing to change.
 */

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ProjectLabelChips } from "../features/admin/components/projectLabels/ProjectLabelChips";
import { folderTagChipSx } from "../features/notes/team-notes/modals/modalTeamFolderTagsHelpers";
import { BASE_COLORS } from "../features/tasks/components/contents/base/sub/tagColorPalette";
import { contrastRatio, getContrastTextColor } from "../features/tasks/utils/contrastTextColor";

const ink = (c: unknown) => (c === "black" ? "#000000" : "#ffffff");

describe("folder-tag chip text", () => {
    it.each(BASE_COLORS.map((c) => [c.name, c.value, getContrastTextColor(c.value)]))(
        "%s (%s) reads at 4.5:1 or more, whatever textColor is stored (%s)",
        (_n, value, stored) => {
            for (const size of ["sm", "md"] as const) {
                const sx = folderTagChipSx({ color: value, textColor: stored }, size);
                expect(contrastRatio(ink(sx.color), value)).toBeGreaterThanOrEqual(4.5);
            }
        }
    );
});

describe("project-label chip text", () => {
    it("every palette colour reads at 4.5:1 or more, even with the old stored textColor", () => {
        const labels = BASE_COLORS.map((c, i) => ({
            labelId: i + 1,
            name: c.name,
            color: c.value,
            textColor: getContrastTextColor(c.value),
        }));
        const { container } = render(<ProjectLabelChips labels={labels as never} />);
        const chips = Array.from(container.querySelectorAll(".MuiChip-root"));
        expect(chips.length).toBe(BASE_COLORS.length);
        chips.forEach((el, i) => {
            const cs = getComputedStyle(el);
            const rgb = (s: string) =>
                "#" +
                (s.match(/\d+/g) ?? [])
                    .slice(0, 3)
                    .map((n) => Number(n).toString(16).padStart(2, "0"))
                    .join("");
            expect(
                contrastRatio(rgb(cs.color), BASE_COLORS[i].value),
                BASE_COLORS[i].name
            ).toBeGreaterThanOrEqual(4.5);
        });
    });
});
