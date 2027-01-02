// MIP-4383: on the Notes page the task preview was drawn twice. The note pane drew its own copy
// under the note, while both hosts (the side panel when wide, the overlay when narrow) drew
// theirs; under an HTML note the top of the second card showed as a strip.
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { NoteContentRenderer } from "../features/notes/common/components/NoteContentRenderer";
import { isNoteTaskPreviewShown } from "../features/notes/task-notes/isNoteTaskPreviewShown";

const phone = vi.hoisted(() => ({ value: false }));
vi.mock("../hooks/common/useIsMobile", () => ({ useIsMobile: () => phone.value }));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../features/tasks/components/contents/TaskPreview", () => ({
    TaskPreview: () => <div data-testid="task-preview" />,
}));
vi.mock("../features/notes/task-notes/components/TaskNoteMain", () => ({
    TaskNoteMain: () => <div data-testid="note-main" />,
}));
vi.mock("../features/notes/my-notes/components/MyNoteMain", () => ({ MyNoteMain: () => null }));
vi.mock("../features/notes/chat-notes/components/ChatNoteMain", () => ({
    ChatNoteMain: () => null,
}));
vi.mock("../features/notes/my-notes/components/MyNoteEditorPanel", () => ({
    MyNoteEditorPanel: () => null,
}));
vi.mock("../features/notes/task-notes/components/TaskNoteEditorPanel", () => ({
    TaskNoteEditorPanel: () => null,
}));
vi.mock("../features/notes/chat-notes/components/ChatNoteEditorPanel", () => ({
    ChatNoteEditorPanel: () => null,
}));

const note = { noteId: 1, noteType: 2, taskId: 6, projectId: 1, title: "Launch notes" };
const useNM = {
    tabItems: [note],
    selectedTabIndex: 0,
    currentNoteType: 2,
    currentTaskNote: note,
    currentTaskNoteChain: [note],
    isTaskVisibleInNote: true,
    openingNote: false,
    tabsApi: { liveTabIds: [], tabs: [], activeTabId: null },
};
const useTM = { currentPreviewTask: { id: 6 }, currentPreviewKind: "task" };

describe("the task preview on the Notes page (MIP-4383)", () => {
    it.each([
        ["wide", false],
        ["narrow", true],
    ])("the note pane draws none (%s): its host draws the only one", (_name, narrow) => {
        phone.value = narrow;
        const props = { useNM, useTM } as unknown as Parameters<typeof NoteContentRenderer>[0];
        render(<NoteContentRenderer {...props} />);
        expect(screen.getByTestId("note-main")).toBeInTheDocument();
        expect(screen.queryByTestId("task-preview")).toBeNull();
    });

    const shown = (nm: object = {}, tm: object = {}) =>
        isNoteTaskPreviewShown(
            { ...useNM, ...nm } as never,
            { ...useTM, ...tm } as unknown as Parameters<typeof isNoteTaskPreviewShown>[1]
        );

    it("shows for a note the sidebar tree does not hold (no chain)", () => {
        expect(shown({ currentTaskNoteChain: undefined })).toBe(true);
    });

    it("stays when the person goes up to a milestone", () => {
        const milestone = {
            currentPreviewTask: undefined,
            currentPreviewKind: "milestone",
            currentPreviewMilestoneId: 3,
        };
        expect(shown({}, milestone)).toBe(true);
    });

    it("is not shown until somebody opens it, nor without a task", () => {
        expect(shown({ isTaskVisibleInNote: false })).toBe(false);
        expect(shown({}, { currentPreviewTask: undefined })).toBe(false);
        expect(shown({ currentTaskNote: null, currentTaskNoteChain: undefined })).toBe(false);
    });
});
