/**
 * The note editor's left gutter on a phone (MIP-2928).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(__dirname, "../App.css"), "utf8");

describe("the editor gutter on a phone (MIP-2928)", () => {
    it("halves the left gutter below 480px and keeps both side-menu buttons, stacked", () => {
        const phone = css.slice(css.indexOf("@media (max-width: 480px)"));
        expect(phone).toMatch(/--note-body-start:\s*22px/);
        expect(phone).toMatch(
            /\.bn-note-side-menu-phone \.bn-side-menu\s*\{[^}]*flex-direction:\s*column/
        );
        // The add-block "+" stays on a phone: the slash menu is the only other way to add a block.
        expect(phone).not.toMatch(/\.bn-note-side-menu-phone[^{]*:first-child/);
        expect(phone).not.toMatch(/\.bn-note-side-menu-phone[^{]*\{[^}]*display:\s*none/);
    });

    it("keeps the wider gutter everywhere else", () => {
        expect(css).toMatch(/--note-body-start:\s*50px;/);
    });
});
