/**
 * The HTML note on a phone (MIP-2948): the title is one line with an ellipsis (the full title is the
 * tooltip), and in a pane that scrolls (the task page's note overlay) the frame is sized from where it
 * starts to the bottom of the visible screen, so the pane never scrolls and the page's own bottom is
 * always on screen.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const htmlView = readFileSync(
    resolve(__dirname, "../features/notes/common/components/HtmlNoteView.tsx"),
    "utf8"
);

describe("the HTML note title and frame on a phone (MIP-2948)", () => {
    it("keeps the title on one line with an ellipsis, and the whole title as the tooltip", () => {
        expect(htmlView).toContain('whiteSpace: "nowrap"');
        expect(htmlView).toContain('textOverflow: "ellipsis"');
        expect(htmlView).toMatch(/<AppTooltip[\s\S]*?title=\{title\}/);
        // Desktop keeps its own wrapping title and has no tooltip.
        expect(htmlView).toContain("disableHoverListener={!phoneTitle}");
    });

    it("sizes the frame to the visible screen where the pane is not pinned", () => {
        expect(htmlView).toContain("const measureTop = isPhone && !fillHeight;");
        expect(htmlView).toContain("var(--app-vh) + var(--app-top-inset)");
        expect(htmlView).toContain("- ${frameTop}px");
        expect(htmlView).toContain("env(safe-area-inset-bottom, 0px)");
        expect(htmlView).toContain('overscrollBehavior: "contain"');
    });

    it("keeps the sandbox exactly as it was", () => {
        expect(htmlView).toContain("sandbox={HTML_NOTE_SANDBOX}");
        expect(htmlView).not.toContain("allow-same-origin");
    });
});
