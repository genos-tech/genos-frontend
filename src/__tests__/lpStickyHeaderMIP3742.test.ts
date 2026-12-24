import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The public pages' header stays at the top (MIP-3742). jsdom lays nothing out, so this reads the
 * rules that make it work; the positions themselves were measured in a browser.
 */
const read = (path: string) => readFileSync(resolve(__dirname, "..", path), "utf8");
const lp = read("lp/kit/lp.css").replace(/\/\*[\s\S]*?\*\//g, "");
const rule = (selector: string) => {
    const start = lp.indexOf(`\n${selector} {`);
    expect(start, selector).toBeGreaterThan(-1);
    return lp.slice(start, lp.indexOf("}", start));
};

describe("public pages: sticky header", () => {
    it("stops #root being a scroll container, on the public pages only", () => {
        expect(rule("body.lp-body #root")).toContain("overflow: visible");
        expect(read("App.css")).toContain("--root-overflow: hidden");
    });

    it("sits below whatever takes the top of the window, and the phone menu below it", () => {
        expect(rule(".lp-header")).toContain("position: sticky");
        expect(rule(".lp-header")).toContain("top: var(--app-top-inset, 0px)");
        expect(rule(".lp-menu")).toContain("calc(64px + var(--app-top-inset, 0px))");
    });
});
