import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { inImportCycle, judgeChange, type FirstLoad } from "../../scripts/bundleGuard";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

const main: FirstLoad = {
    commit: "0123456789abcdef",
    kb: 720,
    modules: { "src/a.ts": 1000, "src/b.ts": 500, "src/gone.ts": 200 },
};

describe("what a change adds to the first load (MIP-4007)", () => {
    it("names the kB and the modules that grew most, new ones included", () => {
        const { level, message } = judgeChange(main, {
            commit: "",
            kb: 721.4,
            modules: { "src/a.ts": 1100, "src/b.ts": 400, "src/new.ts": 3000 },
        });
        expect(level).toBe("warn");
        expect(message).toContain("+1.4 kB gzip");
        expect(message).toContain("main at 012345678: 720.0 kB");
        expect(message).toContain("src/new.ts +3000, src/a.ts +100");
        expect(message).not.toContain("src/b.ts");
    });

    it("does not warn about a small change or a saving", () => {
        expect(judgeChange(main, { ...main, kb: 721 }).level).toBe("ok");
        const saved = judgeChange(main, { ...main, kb: 715 });
        expect(saved.level).toBe("ok");
        expect(saved.message).toContain("-5.0 kB gzip");
    });

    it("says so when the saved size is not the one of the change's base", () => {
        const older = judgeChange(main, main, "fedcba9876543210").message;
        expect(older).toContain("other merges may be counted too");
        const exact = judgeChange(main, main, main.commit).message;
        expect(exact).not.toContain("other merges");
    });

    it("is saved by pushes to main and read by pull requests", () => {
        const ci = readFileSync(resolve(root, ".github/workflows/ci.yml"), "utf8");
        expect(ci).toContain("FIRST_LOAD_BASE: first-load.json");
        expect(ci).toContain("FIRST_LOAD_OUT: first-load.json");
        expect(ci).toContain("key: first-load-${{ github.event.pull_request.base.sha }}");
        expect(ci).toContain("key: first-load-${{ github.sha }}");
    });
});

describe("chunks that load apart import nobody that imports them back (MIP-4007)", () => {
    const imports = new Map([
        ["index.js", ["shared.js"]],
        ["editor.js", ["shared.js", "helper.js"]],
        ["helper.js", ["language.js"]],
        ["language.js", ["editor.js"]],
        ["shared.js", []],
    ]);

    it("finds a chunk that its own imports lead back to", () => {
        expect(inImportCycle(imports, ["editor.js"])).toEqual(["editor.js"]);
    });

    it("leaves alone a chunk that only imports others", () => {
        expect(inImportCycle(imports, ["index.js", "shared.js"])).toEqual([]);
    });
});
