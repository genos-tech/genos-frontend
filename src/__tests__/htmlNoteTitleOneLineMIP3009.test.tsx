// MIP-3009: the HTML note title is one line with an ellipsis at every width and in every host, and the
// whole title is the app's tooltip when (and only when) it is cut off.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HtmlNoteView } from "../features/notes/common/components/HtmlNoteView";

vi.mock("../features/notes/common/services/loadHtmlNote", () => ({
    loadHtmlNoteFrame: () => new Promise(() => {}),
}));

const TITLE = "A very long title ".repeat(7).trim();

/** jsdom has no layout: say how wide the text is and how much of it fits. */
const renderTitle = (textWidth: number, boxWidth: number, fillHeight = false) => {
    render(
        <CssVarsProvider>
            <HtmlNoteView
                accessToken="tok"
                fillHeight={fillHeight}
                noteId={7}
                noteType={1}
                title={TITLE}
                isActive
            />
        </CssVarsProvider>
    );
    const el = document.querySelector("[data-html-note-title]") as HTMLElement;
    Object.defineProperty(el, "scrollWidth", { configurable: true, value: textWidth });
    Object.defineProperty(el, "clientWidth", { configurable: true, value: boxWidth });
    return el;
};

const hover = (el: HTMLElement) => {
    fireEvent.pointerEnter(el);
    fireEvent.mouseOver(el);
    act(() => void vi.advanceTimersByTime(1000));
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe("the HTML note title (MIP-3009)", () => {
    it.each([false, true])("is one line with an ellipsis (fillHeight %s)", (fillHeight) => {
        const style = getComputedStyle(renderTitle(900, 600, fillHeight));
        expect(style.whiteSpace).toBe("nowrap");
        expect(style.overflow).toBe("hidden");
        expect(style.textOverflow).toBe("ellipsis");
    });

    it("shows the whole title in the app's tooltip when it is cut off", () => {
        const el = renderTitle(900, 600);
        hover(el);
        expect(screen.getByRole("tooltip").textContent).toBe(TITLE);
        expect(el).not.toHaveAttribute("title");
    });

    it("has no tooltip when the whole title fits", () => {
        hover(renderTitle(300, 600));
        expect(screen.queryByRole("tooltip")).toBeNull();
    });

    it("insets the title with a margin, so the measured width is the text's own", () => {
        const src = readFileSync(
            resolve(__dirname, "../features/notes/common/components/HtmlNoteView.tsx"),
            "utf8"
        );
        expect(src).toMatch(/data-html-note-title=""[\s\S]{0,300}marginX: TEXT_INSET/);
        expect(src).not.toContain("phoneTitle");
        expect(src).not.toContain("disableHoverListener");
    });
});
