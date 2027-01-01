/** The sample backgrounds are our own drawings, each a file that asks for nothing else. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { PICTURES } from "../prefs";

describe.each(PICTURES)("the %s background", (name) => {
    const text = readFileSync(
        join(process.cwd(), "src/features/huddle/backgrounds", `${name}.svg`),
        "utf8"
    );
    const drawing = new DOMParser().parseFromString(text, "image/svg+xml").documentElement;

    it("has a size, so it can be drawn behind a person", () => {
        expect(drawing.getAttribute("width")).toBe("1280");
        expect(drawing.getAttribute("height")).toBe("720");
    });

    it("holds shapes only: no script, picture, text or outside address", () => {
        expect(drawing.querySelectorAll("script, image, foreignObject, text")).toHaveLength(0);
        expect(text.replace('xmlns="http://www.w3.org/2000/svg"', "")).not.toMatch(
            /https?:|href=|data:|@import|url\((?!#)/
        );
    });
});
