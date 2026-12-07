/**
 * MIP-2708: Ctrl+Cmd / Ctrl+Alt + W closes the open note tab like its x, and the arrows move
 * between tabs without wrapping, only while the strip is on screen.
 */
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { NoteTabStrip } from "../features/notes/common/components/NoteTabStrip";
import { editablePolicy, matchesShortcut } from "../shortcuts";
import * as platformUtil from "../utils/platform";

const TABS = [
    { noteType: 1, noteId: 1, title: "One" },
    { noteType: 2, noteId: 2, title: "Two" },
    { noteType: 3, noteId: 3, title: "Three" },
];

const onClose = vi.fn();
const onSelect = vi.fn();

const Harness = ({ start = 1, tabs = TABS }) => {
    const [selected, setSelected] = useState(start);
    return (
        <NoteTabStrip
            selectedIndex={selected}
            tabs={tabs}
            onCloseTab={onClose}
            onSelect={(i) => {
                onSelect(i);
                setSelected(i);
            }}
        />
    );
};

const mac = () => vi.spyOn(platformUtil, "isMac").mockReturnValue(true);
const other = () => vi.spyOn(platformUtil, "isMac").mockReturnValue(false);

const press = (key: string, mods: object, target: Element | Document = document) =>
    fireEvent.keyDown(target, { key, ...mods });
const MAC = { ctrlKey: true, metaKey: true };
const OTHER = { ctrlKey: true, altKey: true };

afterEach(() => {
    // Unmount first: an open tooltip lives in the body, which is emptied below.
    cleanup();
    vi.restoreAllMocks();
    onClose.mockReset();
    onSelect.mockReset();
    document.body.innerHTML = "";
});

describe("the chords", () => {
    it.each([
        ["mac", MAC, OTHER],
        ["other", OTHER, MAC],
    ] as const)(
        "match on %s and refuse the other platform's modifier",
        (platform, own, theirs) => {
            for (const [id, key] of [
                ["notes.closeTab", "w"],
                ["notes.switchTab", "ArrowLeft"],
                ["notes.switchTab", "ArrowRight"],
            ] as const) {
                expect(matchesShortcut(id, { key, ...own }, platform)).toBe(true);
                expect(matchesShortcut(id, { key, ...theirs }, platform)).toBe(false);
                expect(matchesShortcut(id, { key }, platform)).toBe(false);
            }
        }
    );

    it("W follows the letter rule in text fields; the arrows work there everywhere", () => {
        expect(editablePolicy("notes.closeTab", "mac")).toBe("allow");
        expect(editablePolicy("notes.closeTab", "other")).toBe("skip");
        expect(editablePolicy("notes.switchTab", "mac")).toBe("allow");
        expect(editablePolicy("notes.switchTab", "other")).toBe("allow");
    });
});

describe("on the tab strip", () => {
    it("W closes the selected tab through the same callback as its x", () => {
        mac();
        render(<Harness />);
        press("w", MAC);
        expect(onClose).toHaveBeenCalledWith(1, 2);
        onClose.mockReset();
        fireEvent.click(document.querySelector('[data-tab-close="2-2"]')!);
        expect(onClose).toHaveBeenCalledWith(1, 2);
    });

    it("a held W closes one tab only, and the browser never gets the keys", () => {
        mac();
        render(<Harness />);
        const kept = press("w", { ...MAC, repeat: true });
        expect(kept).toBe(false);
        expect(onClose).not.toHaveBeenCalled();
    });

    it("the arrows move in strip order and stop at both ends", () => {
        mac();
        render(<Harness start={0} />);
        press("ArrowLeft", MAC);
        expect(onSelect).not.toHaveBeenCalled();
        press("ArrowRight", MAC);
        press("ArrowRight", MAC);
        press("ArrowRight", MAC);
        expect(onSelect.mock.calls).toEqual([[1], [2]]);
    });

    it("run the other way in a right-to-left page", () => {
        mac();
        render(
            <div style={{ direction: "rtl" }}>
                <Harness />
            </div>
        );
        press("ArrowRight", MAC);
        expect(onSelect).toHaveBeenCalledWith(0);
    });

    it("with focus on a tab the arrows move one tab, not two", () => {
        mac();
        render(<Harness start={0} />);
        press("ArrowRight", MAC, screen.getByRole("tab", { name: "One" }));
        expect(onSelect.mock.calls).toEqual([[1]]);
    });

    it("Windows: W is left to the editor while typing, the arrows are not", () => {
        other();
        render(
            <>
                <Harness />
                <div contentEditable="true" data-testid="editor" suppressContentEditableWarning />
            </>
        );
        const editor = screen.getByTestId("editor");
        editor.setAttribute("contenteditable", "true");
        press("w", OTHER, editor);
        expect(onClose).not.toHaveBeenCalled();
        press("ArrowRight", OTHER, editor);
        expect(onSelect).toHaveBeenCalledWith(2);
    });

    it("Mac: W works while typing, and the field is left first so it saves", () => {
        mac();
        const onBlur = vi.fn();
        render(
            <>
                <Harness />
                <input aria-label="title" onBlur={onBlur} />
            </>
        );
        const input = screen.getByRole("textbox", { name: "title" });
        input.focus();
        press("w", MAC, input);
        expect(onBlur).toHaveBeenCalled();
        expect(onClose).toHaveBeenCalledWith(1, 2);
    });

    it("does nothing on a hidden page (kept mounted behind another)", () => {
        mac();
        render(
            <div style={{ display: "none" }}>
                <Harness />
            </div>
        );
        press("w", MAC);
        press("ArrowRight", MAC);
        expect(onClose).not.toHaveBeenCalled();
        expect(onSelect).not.toHaveBeenCalled();
    });

    it("does nothing behind a dialog", () => {
        mac();
        render(
            <>
                <Harness />
                <div aria-modal="true" role="dialog" />
            </>
        );
        press("w", MAC);
        expect(onClose).not.toHaveBeenCalled();
    });

    it("a closed dialog that stays mounted does not block them", () => {
        mac();
        render(
            <>
                <Harness />
                <div aria-modal="true" role="dialog" style={{ visibility: "hidden" }} />
            </>
        );
        press("w", MAC);
        expect(onClose).toHaveBeenCalled();
    });

    it("with one tab: close works, the arrows do nothing", () => {
        mac();
        render(<Harness start={0} tabs={[TABS[0]]} />);
        press("ArrowRight", MAC);
        press("ArrowLeft", MAC);
        press("w", MAC);
        expect(onSelect).not.toHaveBeenCalled();
        expect(onClose).toHaveBeenCalledWith(0, 1);
    });

    it("shows the chord on the selected tab's x and announces it", async () => {
        mac();
        render(<Harness />);
        expect(document.querySelector('[data-tab-close="2-2"]')).toHaveAttribute(
            "title",
            "Close tab (Ctrl+⌘+W)"
        );
        expect(document.querySelector('[data-tab-close="1-1"]')).toHaveAttribute(
            "title",
            "Close tab"
        );
        expect(screen.getByRole("tab", { name: "Two" })).toHaveAttribute(
            "aria-keyshortcuts",
            "Delete Control+Meta+W"
        );
        // The tab's own hint is the app's tooltip (MIP-3009), and never its name.
        const one = screen.getByRole("tab", { name: "One" });
        expect(one).not.toHaveAttribute("title");
        fireEvent.mouseOver(one);
        const tip = await screen.findByRole("tooltip");
        expect(tip.textContent).toBe("One\nCtrl+⌘+← / →");
        expect(screen.getByRole("tab", { name: "One" })).toBe(one);
    });
});
