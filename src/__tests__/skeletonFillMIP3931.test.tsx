/**
 * MIP-3931: a loading placeholder stands out from the card it is on in the dark theme,
 * in every colour theme, through the whole pulse.
 */

import { Skeleton } from "@mui/joy";
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { buildJoyTheme } from "../theme/purplePalette";
import { THEME_PRIMITIVES, ThemeId } from "../theme/themePalettes";
import { g } from "../theme/tokens";
import { composite, contrast } from "../theme/tokens/color";
import { Alpha, buildRoles } from "../theme/tokens/roles";

const THEMES = Object.keys(THEME_PRIMITIVES) as ThemeId[];

afterEach(cleanup);

const emittedCss = () =>
    Array.from(document.querySelectorAll("style"))
        .flatMap((s) =>
            s.textContent
                ? [s.textContent]
                : Array.from(s.sheet?.cssRules ?? []).map((r) => r.cssText)
        )
        .join("\n")
        .replace(/\s+/g, "");

describe("placeholder fill (MIP-3931)", () => {
    it("is set by the theme for every Joy Skeleton, in dark mode", () => {
        const { container } = render(
            <CssVarsProvider theme={buildJoyTheme("purple")}>
                <Skeleton height={12} variant="rectangular" width={80} />
            </CssVarsProvider>
        );
        const cls = Array.from(container.querySelector("span")!.classList).find((c) =>
            c.startsWith("css-")
        )!;
        const dark = `[data-joy-color-scheme="dark"].${cls}`;
        expect(emittedCss()).toContain(`${dark}::before{background:${g.border.default};}`);
        expect(emittedCss()).toContain(`${dark}{--unstable_pulse-bg:${g.hover};}`);
    });

    it.each(THEMES)("%s: shows on every dark surface, at both ends of the pulse", (id) => {
        const r = buildRoles(id, "dark");
        const on = (fill: Alpha, under: string, opacity = 1) =>
            contrast(composite(fill.hex, fill.a * opacity, under), under);
        for (const under of [r.bg, r.bgSubtle, r.surface, r.surfaceRaised]) {
            // `g.border.default` at rest, `g.hover` at Joy's mid-pulse (0.8 opacity).
            expect(on(r.border, under)).toBeGreaterThan(1.25);
            expect(on(r.hover, under, 0.8)).toBeGreaterThan(1.08);
        }
    });
});
