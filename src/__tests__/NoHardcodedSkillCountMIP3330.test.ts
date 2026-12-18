import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// MIP-3330: the number of /genos: skills differs per edition and changes with
// each plugin release, so no copy may state it.
function walk(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p, out);
        else if (/\.(ts|tsx|md|json)$/.test(name)) out.push(p);
    }
    return out;
}

describe("skill count is never hard-coded (MIP-3330)", () => {
    it("no copy puts a number in front of the /genos: skills", () => {
        const root = join(__dirname, "..");
        const files = [
            ...walk(join(root, "i18n")),
            ...walk(join(root, "manual")),
            join(root, "lp", "DevelopersPage.tsx"),
        ];
        const bad =
            /(?<![\w])(\d+|[١-٩]+)\s*(個の|个|개의)?\s*(?:\/genos:|`\/genos:`|\u2066\/genos:)(?![a-z])/;
        const hits = files.filter((f) => bad.test(readFileSync(f, "utf8")));
        expect(hits).toEqual([]);
    });
});
