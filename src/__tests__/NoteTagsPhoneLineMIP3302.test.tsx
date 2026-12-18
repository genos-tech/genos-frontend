/**
 * MIP-3302: a phone shows a note's tags on one line under the header (two chips and "+N"), a tap
 * opens the tag dialog, and the dialog says a tap puts a tag on the note.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NoteTagsPhoneLine } from "../features/notes/tags/NoteTagsPhoneLine";
import { resetNoteTags } from "../features/notes/tags/noteTagsStore";
import { en } from "../i18n/locales/en";
import type { UserProps } from "../types/admin";

const auth = vi.hoisted(() => ({ accessToken: "token-1" }));
vi.mock("../context/authState", () => ({ useAuth: () => auth }));

const mobile = vi.hoisted(() => ({ value: true }));
vi.mock("../hooks/common/useIsMobile", () => ({ useIsMobile: () => mobile.value }));

const api = vi.hoisted(() => ({
    loadNoteTags: vi.fn(),
    loadNoteTagLinks: vi.fn(),
    createNoteTag: vi.fn(),
    updateNoteTag: vi.fn(),
    deleteNoteTag: vi.fn(),
    setNoteTags: vi.fn(),
}));
vi.mock("../features/notes/tags/services/noteTags", () => api);

const me = { userId: "u1", teamId: "team-1" } as UserProps;
const tag = (tagId: number, name: string) => ({
    tagId,
    name,
    color: "#ffa823",
    textColor: "#000000",
    isDefault: false,
    noteCount: 1,
});
const nmWith = (roleId = 1) =>
    ({
        currentMyNote: { noteId: 10 },
        currentNoteMembers: [{ userId: "u1", roleId }],
        teamNoteMeta: [],
        teamNoteFolders: [],
    }) as never;

const show = (nm = nmWith()) =>
    render(
        <CssVarsProvider>
            <NoteTagsPhoneLine myself={me} noteType={1} useNM={nm} />
        </CssVarsProvider>
    );

beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    resetNoteTags();
    mobile.value = true;
    api.loadNoteTags.mockResolvedValue([tag(1, "A"), tag(2, "B"), tag(3, "C"), tag(4, "D")]);
});

describe("the phone tag line", () => {
    it("shows two chips and +N, and a tap opens the dialog with its hint", async () => {
        api.loadNoteTagLinks.mockResolvedValue([
            { noteType: 1, noteId: 10, tagIds: [1, 2, 3, 4] },
        ]);
        show();
        await screen.findByText("+2");
        expect(screen.getByText("A")).toBeTruthy();
        expect(screen.getByText("B")).toBeTruthy();
        expect(screen.queryByText("C")).toBeNull();
        fireEvent.click(screen.getByText("+2"));
        await screen.findByText(en.notes.tags.tapHint);
    });

    it("shows nothing for an untagged note, or on a desktop", async () => {
        api.loadNoteTagLinks.mockResolvedValue([]);
        const { container } = show();
        await Promise.resolve();
        expect(container.querySelector("[data-note-tags-phone-line]")).toBeNull();
    });

    it("on a desktop the header holds the chips, not this line", async () => {
        mobile.value = false;
        api.loadNoteTagLinks.mockResolvedValue([{ noteType: 1, noteId: 10, tagIds: [1] }]);
        const { container } = show();
        await Promise.resolve();
        expect(container.querySelector("[data-note-tags-phone-line]")).toBeNull();
    });

    it("a viewer sees the chips but a tap opens nothing", async () => {
        api.loadNoteTagLinks.mockResolvedValue([{ noteType: 1, noteId: 10, tagIds: [1] }]);
        show(nmWith(3));
        fireEvent.click(await screen.findByText("A"));
        expect(screen.queryByText(en.notes.tags.tapHint)).toBeNull();
    });

    it("the menu entry reads Tags", () => {
        expect(en.notes.tags.add).toBe("Tags");
    });
});
