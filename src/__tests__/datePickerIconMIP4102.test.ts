/**
 * MIP-4102: the calendar icon of a date field was black on black in dark mode. The browser
 * already draws it from `color-scheme`, so a style that inverts it turns the right icon wrong.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

import { datePickerSx } from "../components/ui/datePickerSx";

const SRC = join(__dirname, "..");

const sources = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return entry.name === "__tests__" ? [] : sources(path);
        return /\.(tsx?|css)$/.test(entry.name) ? [path] : [];
    });

/** The files that style the icon themselves; each gets `datePickerSx` or spreads it. */
const styled = sources(SRC)
    .map((path) => ({ path: relative(SRC, path), text: readFileSync(path, "utf8") }))
    .filter(({ text }) => text.includes("calendar-picker-indicator"));

describe("the calendar icon of a date field", () => {
    it("takes its colour from the app's theme, not the computer's", () => {
        expect(datePickerSx["& input"].colorScheme).toBe("light");
        expect(datePickerSx['[data-joy-color-scheme="dark"] & input'].colorScheme).toBe("dark");
    });

    it("is styled in one place, and never turned around with a filter", () => {
        expect(styled.map(({ path }) => path).sort()).toEqual([
            "components/ui/datePickerSx.ts",
            "features/tasks/components/table/cellEditors.tsx",
        ]);
        for (const { path, text } of styled) {
            expect(text, path).not.toMatch(/filter:/);
        }
    });
});
