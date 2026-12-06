import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(__dirname, "../App.css"), "utf8");

// The block that styles the bar itself, not the `.bn-formatting-toolbar .mantine-Button-root` rule.
const rule = css.match(/\n\.bn-formatting-toolbar \{([^}]*)\}/)?.[1] ?? "";

describe("the formatting toolbar on a phone (MIP-2869)", () => {
    it("is never wider than the screen, so its buttons can be scrolled to", () => {
        expect(rule).toContain("max-width: calc(100vw - 16px)");
    });

    it("keeps its centring and does not change where it sits", () => {
        expect(rule).toContain("margin-inline: auto");
        expect(rule).not.toMatch(/(^|\s)(position|top|left|right|transform)\s*:/);
    });
});
