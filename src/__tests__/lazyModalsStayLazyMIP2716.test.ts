import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

// MIP-2716: Settings (about 90 kB of the critical path on its own) and the calendar are opened on
// demand. One stray module-scope import puts them back in the entry chunk, and the bundle guard cannot
// see it (the chunk is merged into the entry, so no lazy chunk is left to find). So the rule is checked
// at the source: only the lazy wrappers (and code inside the lazy chunk itself) import them for real.

const SRC = join(__dirname, "..");

const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
        const full = join(dir, name);
        if (name === "__tests__" || name === "node_modules") return [];
        return statSync(full).isDirectory() ? walk(full) : /\.(ts|tsx)$/.test(name) ? [full] : [];
    });

const LAZY: Array<{ module: RegExp; allowedIn: string[]; what: string }> = [
    {
        what: "the Settings modal (components/layout/SettingsModal)",
        module: /from\s+["'](?:\.{1,2}\/)+(?:components\/layout\/)?SettingsModal["']/,
        allowedIn: [
            "components/layout/LazySettingsModal.tsx",
            // Lazy itself (see LazySpotlightSettingsModal): its sections come from Settings.
            "features/spotlight/SpotlightSettingsModal.tsx",
        ],
    },
    {
        what: "the calendar modal (features/calendar/components/CalendarModal)",
        module: /from\s+["'](?:\.{1,2}\/)+(?:features\/calendar\/components\/)?CalendarModal["']/,
        allowedIn: ["features/calendar/components/LazyCalendarModal.tsx"],
    },
    {
        what: "the Spotlight settings modal (features/spotlight/SpotlightSettingsModal)",
        module: /from\s+["'](?:\.{1,2}\/)+(?:features\/spotlight\/)?SpotlightSettingsModal["']/,
        allowedIn: ["features/spotlight/LazySpotlightSettingsModal.tsx"],
    },
];

/** Static imports only: `import type ...` and `import("...")` are not in the entry. */
const staticImports = (source: string, module: RegExp): boolean =>
    source
        .split("\n")
        .some(
            (line) =>
                /^\s*import\s/.test(line) && !/^\s*import\s+type\b/.test(line) && module.test(line)
        ) ||
    // A multi-line `import { ... } from "..."`.
    [...source.matchAll(/import\s+(?!type\b)[^;]*?from\s+["'][^"']+["']/gs)].some((m) =>
        module.test(m[0])
    );

describe("modals that must stay lazy (MIP-2716)", () => {
    const files = walk(SRC).map((f) => ({
        rel: relative(SRC, f),
        source: readFileSync(f, "utf8"),
    }));

    it.each(LAZY)("nothing imports $what at module scope", ({ module, allowedIn }) => {
        const offenders = files
            .filter(({ rel, source }) => !allowedIn.includes(rel) && staticImports(source, module))
            .map(({ rel }) => rel);
        expect(offenders).toEqual([]);
    });

    it("the scan sees a static import when there is one (so an empty result means something)", () => {
        expect(
            staticImports(`import { SettingsModal } from "./SettingsModal";`, LAZY[0].module)
        ).toBe(true);
        expect(
            staticImports(
                `import {\n  SettingsModal,\n} from "../../components/layout/SettingsModal";`,
                LAZY[0].module
            )
        ).toBe(true);
        expect(
            staticImports(`import type { SettingsTabKey } from "./SettingsModal";`, LAZY[0].module)
        ).toBe(false);
        expect(staticImports(`const x = import("./SettingsModal");`, LAZY[0].module)).toBe(false);
    });
});
