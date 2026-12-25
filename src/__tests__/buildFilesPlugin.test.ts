// @vitest-environment node
import { describe, expect, it } from "vitest";

import { assetFiles, buildId } from "../../scripts/buildFiles";

describe("build file list (scripts/buildFiles.ts)", () => {
    it("lists what is served from /assets/, without source maps", () => {
        expect(
            assetFiles(["index.html", "assets/b.js", "assets/b.js.map", "assets/a.css", "sw.js"])
        ).toEqual(["/assets/a.css", "/assets/b.js"]);
    });

    it("names the same files the same, and other files otherwise", () => {
        expect(buildId(["/assets/a.js"])).toBe(buildId(["/assets/a.js"]));
        expect(buildId(["/assets/a.js"])).not.toBe(buildId(["/assets/b.js"]));
    });
});
