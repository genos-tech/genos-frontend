/**
 * MIP-2269: no build may run dependency install scripts. Railway builds with
 * Nixpacks, whose default install phase is a plain `npm ci`, so `nixpacks.toml`
 * has to replace it; CI and the Cloud Run image say so themselves.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(resolve(__dirname, "../..", file), "utf8");

/** Every `npm ci` command in a build file, comments left out. */
const installs = (file: string) =>
    read(file)
        .split("\n")
        .filter((line) => !line.trim().startsWith("#"))
        .flatMap((line) => line.match(/npm ci[^&"'\n]*/g) ?? []);

describe.each(["nixpacks.toml", ".github/workflows/ci.yml", "Dockerfile.cloudrun"])(
    "%s",
    (file) => {
        it("installs without dependency scripts, then runs patch-package", () => {
            expect(installs(file).length).toBeGreaterThan(0);
            for (const command of installs(file)) expect(command).toContain("--ignore-scripts");
            expect(read(file)).toContain("npx patch-package");
        });
    }
);
