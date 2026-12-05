import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(__dirname, "../App.css"), "utf8");

describe("the editor's text font (MIP-2879)", () => {
    it("leaves a formula to KaTeX's fonts", () => {
        expect(css).toContain(
            ".bn-root[data-changing-font-demo] .bn-editor *:not(:where(.katex, .katex *)) {"
        );
        expect(css).not.toContain(".bn-root[data-changing-font-demo] .bn-editor * {");
    });
});
