import { describe, expect, it } from "vitest";

import { matchMathStyles } from "../components/editors/blocks/mermaidModule";

describe("a formula's box (MIP-2681)", () => {
    const svg = (label: string) =>
        `<svg xmlns="http://www.w3.org/2000/svg"><foreignObject width="40" height="20">` +
        `<div xmlns="http://www.w3.org/1999/xhtml" style="width: fit-content;">${label}</div>` +
        `</foreignObject></svg>`;

    it("shows the formula as it was measured: the body's text size, the maths font", () => {
        document.body.style.fontSize = "14px";
        const out = matchMathStyles(svg('<span class="katex"><math><mi>x</mi></math></span>'));
        expect(out).toContain("font-family: math;");
        expect(out).toContain("font-size: 14px");
        document.body.style.fontSize = "";
    });

    it("leaves a label without a formula alone", () => {
        const plain = svg("hello");
        expect(matchMathStyles(plain)).toBe(plain);
    });
});
