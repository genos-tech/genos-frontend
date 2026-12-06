/**
 * Deleting a Team Notes note takes Editor on the folder (the server answers a viewer 403), so a
 * viewer's "⋯" menu does not offer "Delete Note" (MIP-2916). "Import Markdown…" stays: it creates
 * a note in My Notes, which the server allows. Editors and My Notes keep everything.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { NoteHeaderActions } from "../features/notes/common/components/NoteHeaderActions";
import { en } from "../i18n/locales/en";

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "t" }) }));
vi.mock("../services/notifications/notificationsContextState", () => ({
    useNotificationsContext: () => ({
        isTargetMutedByKey: () => false,
        setTargetMutedByKey: vi.fn(),
    }),
}));

const openMenu = (noteId: number, roleId: number, noteType = 8) => {
    const useNM = {
        currentChatNote: null,
        currentMyNote: { body: [], noteId, title: "A note" },
        currentNoteMembers: [],
        currentNoteVersions: [],
        myNoteFolders: [],
        myNoteMeta: [],
        // Note 2 is a sub-note of note 1: its folder is its parent's.
        teamNoteMeta: [
            { noteId: 1, parentNoteId: null, folderId: 7 },
            { noteId: 2, parentNoteId: 1, folderId: null },
        ],
        teamNoteFolders: [{ folderId: 7, myRoleId: roleId }],
        currentTaskNote: null,
        loadNote: vi.fn(),
        setIsTaskNoteVisible: vi.fn(),
    } as never;
    render(
        <MemoryRouter>
            <CssVarsProvider>
                <NoteHeaderActions
                    currentTask={undefined}
                    isInTaskPage={false}
                    myself={{ userId: "u1", userName: "Me" } as never}
                    noteType={noteType}
                    pmChat={undefined}
                    setMyself={vi.fn()}
                    socket={null}
                    useCM={{} as never}
                    useNM={useNM}
                    useTEM={{ teamMembers: [] } as never}
                    useUISM={{} as never}
                    onCloseNotes={vi.fn()}
                    onCreateChildNote={vi.fn()}
                    onCreateNewNote={vi.fn()}
                    onDeleteNote={vi.fn()}
                    onOpenTask={vi.fn()}
                />
            </CssVarsProvider>
        </MemoryRouter>
    );
    const triggers = screen.getAllByRole("button", { name: /more/i });
    fireEvent.click(triggers[triggers.length - 1]);
    // The menu is open (this row is offered to everyone here).
    expect(screen.getByText(en.notes.header.exportMarkdown)).toBeTruthy();
    return screen.queryByText(en.notes.header.deleteNote);
};

describe("Delete Note in the note's menu", () => {
    it("is not offered to a Team Notes viewer, on a note or its sub-note", () => {
        expect(openMenu(1, 3)).toBeNull();
        expect(openMenu(2, 3)).toBeNull();
    });
    it("stays for a folder editor and owner", () => {
        expect(openMenu(2, 2)).not.toBeNull();
        expect(openMenu(1, 1)).not.toBeNull();
    });
    it("stays on a note outside Team Notes", () => {
        expect(openMenu(99, 3, 1)).not.toBeNull();
    });
});
