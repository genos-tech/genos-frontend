// @vitest-environment node
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { assetFiles, buildId, codeHashes } from "../../scripts/buildFiles";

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

it("lists the hash of each code file as it was written (MIP-3847)", () => {
    const dir = mkdtempSync(join(tmpdir(), "genos-hashes-"));
    mkdirSync(join(dir, "assets"));
    writeFileSync(join(dir, "assets/a.js"), "a();");
    writeFileSync(join(dir, "assets/a.css"), "a{}");
    writeFileSync(join(dir, "assets/logo.png"), "png");
    const sha = (text: string) => createHash("sha256").update(text).digest("hex");
    expect(codeHashes(dir, ["/assets/a.js", "/assets/a.css", "/assets/logo.png"])).toEqual({
        "/assets/a.js": sha("a();"),
        "/assets/a.css": sha("a{}"),
    });
    rmSync(dir, { recursive: true });
});
