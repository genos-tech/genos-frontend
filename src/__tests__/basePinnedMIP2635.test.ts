/**
 * MIP-2635: Railway builds this service with Nixpacks, which picks its own base
 * image by tag. `nixpacks.toml` names it by digest instead.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const nixpacks = readFileSync(resolve(__dirname, "../..", "nixpacks.toml"), "utf8");

describe("nixpacks.toml", () => {
    it("pins the base image by digest", () => {
        // A top-level key: after a `[table]` header Nixpacks would not read it as the build image.
        const topLevel = nixpacks.split(/^\[/m)[0];
        expect(topLevel).toMatch(
            /^buildImage = "ghcr\.io\/railwayapp\/nixpacks:[\w.-]+@sha256:[0-9a-f]{64}"$/m
        );
        // No second image: a `runImage` would need its own digest.
        expect(nixpacks).not.toMatch(/^\s*runImage\s*=/m);
    });
});
