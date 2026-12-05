// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(__dirname, "../App.css"), "utf8");

describe("code and formulas on a right-to-left page (MIP-2693)", () => {
    it("keeps them left to right and isolated", () => {
        expect(css).toMatch(
            /\[dir="rtl"\]\s+:is\(pre, code, \.katex, \.katex-display, [^{]*codeBlock[^{]*\{\s*direction: ltr;\s*unicode-bidi: isolate;/
        );
    });
});
