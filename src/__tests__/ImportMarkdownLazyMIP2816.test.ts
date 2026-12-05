// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const src = resolve(__dirname, "..");
const sources = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (name === "__tests__") return [];
        if (statSync(path).isDirectory()) return sources(path);
        return /\.tsx?$/.test(name) ? [path] : [];
    });

describe("the import dialog is fetched on demand (MIP-2816)", () => {
    it("has no static value import anywhere", () => {
        const offenders = sources(src).filter(
            (path) =>
                [
                    ...readFileSync(path, "utf8").matchAll(
                        /^import\s+(?!type\b)[^;]*?from\s+"[^"]*\/ModalImportMarkdown";/gm
                    ),
                ].length
        );
        expect(offenders).toEqual([]);
    });
});
