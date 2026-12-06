/**
 * The HTML note on a phone (MIP-2927): edge to edge, with a swipe cue on the right edge.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const htmlView = readFileSync(
    resolve(__dirname, "../features/notes/common/components/HtmlNoteView.tsx"),
    "utf8"
);

describe("the HTML note on a phone (MIP-2927)", () => {
    it("has no side margin, side border or rounded corners on a phone", () => {
        expect(htmlView).toContain('const FRAME_INSET = { xs: 0, md: "16px" };');
        expect(htmlView).toMatch(/borderRadius: \{ xs: 0, md: g\.radius\.md \}/);
        // Width only (MIP-2751): the `borderInline` shorthand reset the side colours.
        expect(htmlView).toMatch(/borderInlineWidth: \{ xs: 0, md: "1px" \}/);
    });

    it("draws a swipe cue on the right edge only on a phone, letting touches through", () => {
        expect(htmlView).toContain("data-html-note-edge");
        expect(htmlView).toMatch(/display: \{ xs: "block", md: "none" \}/);
        expect(htmlView).toContain('boxShadow: "inset -12px 0 10px -10px');
        expect(htmlView).toContain('pointerEvents: "none"');
    });
});
