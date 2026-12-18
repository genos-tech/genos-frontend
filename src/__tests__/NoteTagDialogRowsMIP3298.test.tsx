/**
 * MIP-3298: on a phone a long tag name pushed Rename and Delete past the sheet's right edge.
 * jsdom has no layout, so this pins the style rules that keep a row inside its width: the name
 * side may shrink, the usage text stays on one line, the action buttons never shrink.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ModalNoteTags } from "../features/notes/tags/ModalNoteTags";
import { resetNoteTags } from "../features/notes/tags/noteTagsStore";
import type { UserProps } from "../types/admin";
import type { NoteTagWithUsage } from "../types/notes";

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "t" }) }));

const api = vi.hoisted(() => ({
    loadNoteTags: vi.fn(),
    loadNoteTagLinks: vi.fn(),
    createNoteTag: vi.fn(),
    updateNoteTag: vi.fn(),
    deleteNoteTag: vi.fn(),
    setNoteTags: vi.fn(),
}));
vi.mock("../features/notes/tags/services/noteTags", () => api);

const LONG = "A very long tag name of forty chars!!!!!";
const vocab = [
    {
        tagId: 1,
        name: LONG,
        color: "#ffa823",
        textColor: "#000000",
        isDefault: false,
        noteCount: 0,
    } as NoteTagWithUsage,
];

beforeEach(() => {
    resetNoteTags();
    api.loadNoteTags.mockResolvedValue(vocab);
    api.loadNoteTagLinks.mockResolvedValue([]);
});

describe("tag dialog row layout", () => {
    it("lets the name shrink, keeps usage on one line and the buttons at full size", async () => {
        render(
            <CssVarsProvider>
                <ModalNoteTags
                    myself={{ userId: "u1", teamId: "team-1" } as UserProps}
                    note={{ noteType: 1, noteId: 10 }}
                    open
                    onClose={vi.fn()}
                />
            </CssVarsProvider>
        );
        await screen.findByText(LONG);
        const row = document.querySelector(`[data-note-tag-row="${LONG}"]`) as HTMLElement;
        expect(getComputedStyle(row).minWidth).toBe("0px");

        const picker = row.querySelector("[data-note-tag-name]") as HTMLElement;
        expect(getComputedStyle(picker).minWidth).toBe("0px");
        expect(getComputedStyle(picker).flexShrink).toBe("1");

        const usage = row.querySelector("[data-note-tag-usage]") as HTMLElement;
        expect(getComputedStyle(usage).whiteSpace).toBe("nowrap");
        expect(getComputedStyle(usage).minWidth).toBe("0px");

        const actions = row.querySelector("[data-note-tag-actions]") as HTMLElement;
        expect(getComputedStyle(actions).flexShrink).toBe("0");
    });
});
