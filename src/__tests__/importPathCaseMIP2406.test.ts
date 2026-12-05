/**
 * No two tracked files may be one path on a case-insensitive disk (the macOS default), also as an
 * import sees them: `./TodaySummary` found `todaySummary.ts` there, and `tsc` failed (MIP-2406).
 */
import { execFileSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");

/** What an `import` names: the path without a module's extension. */
const importPath = (file: string) => file.replace(/(\.d)?\.([cm]?[jt]s|[jt]sx)$/, "");

/** Groups of files whose `key` differs only by letter case. */
const caseClashes = (files: string[], key: (file: string) => string): string[][] => {
    const groups = new Map<string, string[]>();
    for (const file of files) {
        const folded = key(file).toLowerCase();
        groups.set(folded, [...(groups.get(folded) ?? []), file]);
    }
    return [...groups.values()].filter((group) => new Set(group.map(key)).size > 1);
};

describe("file names that differ only by letter case", () => {
    const tracked = execFileSync("git", ["ls-files", "-z"], {
        cwd: root,
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
    })
        .split("\0")
        .filter(Boolean);

    it("are caught, with or without the extension", () => {
        expect(caseClashes(["a/Thing.tsx", "a/thing.ts"], importPath)).toHaveLength(1);
        expect(caseClashes(["a/Readme.md", "a/README.md"], (f) => f)).toHaveLength(1);
        expect(caseClashes(["a/thing.ts", "a/thing.tsx", "a/Thing.css"], importPath)).toEqual([]);
    });

    it("are not in the repository", () => {
        expect(tracked.length).toBeGreaterThan(100);
        expect(caseClashes(tracked, (file) => file)).toEqual([]);
        expect(caseClashes(tracked, importPath)).toEqual([]);
    });
});
