import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { judgeBudget } from "../../scripts/bundleGuard";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

describe("the critical-path budget (MIP-2716)", () => {
    it("passes at the budget", () => {
        expect(judgeBudget(760, true).level).toBe("ok");
    });

    it("fails a build over budget when enforced, and only warns otherwise", () => {
        expect(judgeBudget(760.1, true).level).toBe("error");
        expect(judgeBudget(760.1, false).level).toBe("warn");
    });

    it("is enforced by the CI build and not by the deploy build", () => {
        const read = (file: string) => readFileSync(resolve(root, file), "utf8");
        expect(read(".github/workflows/ci.yml")).toContain('ENFORCE_BUNDLE_BUDGET: "1"');
        expect(read("railway.toml")).not.toContain("ENFORCE_BUNDLE_BUDGET");
        expect(read("package.json")).not.toContain("ENFORCE_BUNDLE_BUDGET");
    });
});
