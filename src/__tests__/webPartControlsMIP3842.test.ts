/** The phone app's control styles never reach a browser (MIP-3842). */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(__dirname, "../features/webPart/webPartControls.css"), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    // A keyframe's steps are not selectors.
    .replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");

describe("webPartControls.css", () => {
    it("starts every rule at the mark only a page inside the app has", () => {
        const selectors = [...css.matchAll(/([^{}]+)\{/g)]
            .map((match) => match[1]!.trim())
            .filter((selector) => !selector.startsWith("@"));
        expect(selectors.length).toBeGreaterThan(10);
        // One rule may name several, but each of them starts at the mark.
        const loose = selectors
            .flatMap((selector) => selector.split(/,(?![^(]*\))/))
            .filter((one) => !one.trim().startsWith(":root[data-web-part]"));
        expect(loose).toEqual([]);
    });

    it("is loaded by the part of the app that only a web part runs", () => {
        const guard = readFileSync(
            join(__dirname, "../features/webPart/WebPartGuard.tsx"),
            "utf8"
        );
        expect(guard).toContain('import "./webPartControls.css";');
    });
});
