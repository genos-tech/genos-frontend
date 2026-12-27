/**
 * `type()` text follows the browser's text size (MIP-4068): the variables it reads are rem, and at
 * the default 16px they are exactly the px of the scale, so nothing looks different there.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { textScale, TYPE_SCALE } from "../theme/tokens";
import { scaleVars } from "../theme/tokens/tokenStyles";

const SRC = join(__dirname, "..");

const sources = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter(
    (f) => /\.(ts|tsx|css)$/.test(f) && !f.startsWith("__tests__")
);

const px = (value: string): number => {
    const match = /^([\d.]+)rem$/.exec(value);
    expect(match, value).not.toBeNull();
    return Number(match![1]) * 16;
};

describe("the type scale is rem", () => {
    const vars = new Map(scaleVars());

    it.each(Object.entries(TYPE_SCALE))("%s: size and line height", (level, s) => {
        expect(px(vars.get(`type-${level}-size`)!)).toBe(s.size);
        expect(px(vars.get(`type-${level}-line`)!)).toBe(s.line);
    });

    it("no view re-scales a type variable in px", () => {
        const offenders = sources.filter((f) =>
            /--g-type-[a-z-]+-(size|line)["']?\s*:\s*["']?[\d.]+px/.test(
                readFileSync(join(SRC, f), "utf8")
            )
        );
        expect(offenders).toEqual([]);
    });
});

describe("textScale", () => {
    const root = document.documentElement;

    it("is 1 at the default size and grows with the root font size", () => {
        expect(textScale()).toBe(1);
        root.style.fontSize = "24px";
        expect(textScale()).toBe(1.5);
        root.style.fontSize = "";
    });
});
