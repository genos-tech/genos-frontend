/**
 * MIP-2993: a note says when it was last edited. The time is the first item of the header's
 * right-hand group (the task note header shows it where the owner-project icon was), and the
 * task's Notes tab shows it on every row, newest first.
 *
 * The time is `tsEdited` (or a newer save / version row), never `tsUpdated` when something
 * better is known: a move bumps `tsUpdated` without anyone editing the note.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { NoteHeaderActions } from "../features/notes/common/components/NoteHeaderActions";
import {
    noteEditedAt,
    recordNoteEdited,
    sortByLastEdit,
} from "../features/notes/common/services/noteEditedAt";
import { saveNote } from "../features/notes/common/services/saveNote";
import { TaskTabBlock } from "../features/tasks/components/contents/base/TaskTabBlock";
import { NoteManagementState } from "../hooks/notes/useNoteManagement";
import { en } from "../i18n/locales/en";

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "t" }),
    useOptionalAccessToken: () => "t",
}));
vi.mock("../services/notifications/notificationsContextState", () => ({
    useNotificationsContext: () => null,
}));
vi.mock("../features/tasks/components/TaskInfoPill", () => ({
    TaskInfoPill: () => <div data-testid="task-pill" />,
}));
vi.mock("../components/ui/avatars/ProjectAvatar", () => ({
    ProjectAvatar: () => <div data-testid="project-avatar" />,
}));
vi.mock("../features/tasks/components/contents/base/sub/TaskCommentList", () => ({
    TaskCommentList: () => null,
}));
vi.mock("../features/tasks/components/contents/base/sub/TaskCommentEditorBlock", () => ({
    TaskCommentEditorBlock: () => null,
}));
vi.mock("../features/tasks/components/contents/base/sub/TaskActivityFeed", () => ({
    TaskActivityFeed: () => null,
}));
vi.mock("../features/notes/task-notes/services/sendUpdatedTaskNote", () => ({
    sendUpdatedTaskNote: vi.fn(async () => ({ ts_updated_at: new Date().toISOString() })),
}));
vi.mock("../features/notes/common/services/addNote", () => ({
    addNote: vi.fn().mockResolvedValue(null),
}));

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000 - 60_000).toISOString();
const edited = (time: string) => en.notes.header.edited.replace("{time}", time);

const header = (noteType: number, note: object, nm: object = {}) => {
    const useNM = {
        currentChatNote: null,
        currentMyNote: noteType === 2 ? null : note,
        currentTaskNote: noteType === 2 ? note : null,
        currentNoteMembers: [],
        currentNoteVersions: [],
        myNoteFolders: [],
        myNoteMeta: [],
        teamNoteMeta: [],
        teamNoteFolders: [],
        ...nm,
    } as never;
    return render(
        <MemoryRouter>
            <CssVarsProvider>
                <NoteHeaderActions
                    currentTask={noteType === 2 ? ({ id: 42 } as never) : undefined}
                    isInTaskPage={false}
                    myself={{ userId: "u1", userName: "Me" } as never}
                    noteType={noteType}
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
};

const firstItem = () => {
    const time = document.querySelector("time") as HTMLElement;
    // The strip is the time's parent; the time must lead it.
    expect(time.parentElement?.firstElementChild).toBe(time);
    return time;
};

const note = (noteId: number, over: object = {}) => ({
    noteType: 1,
    noteId,
    title: `Note ${noteId}`,
    body: [],
    tsUpdated: daysAgo(1),
    tsEdited: daysAgo(3),
    ...over,
});

describe("the note header", () => {
    it("shows the edit time first, left of New Note", () => {
        header(1, note(1));
        expect(firstItem().textContent).toBe(edited("3 days ago"));
        expect(screen.getByText(en.notes.header.newNote)).toBeTruthy();
    });

    it("shows it first on a task note, with the task pill and no owner-project icon", () => {
        header(2, note(2, { noteType: 2 }));
        const time = firstItem();
        expect(time.nextElementSibling).toBe(screen.getByTestId("task-pill"));
        expect(screen.queryByTestId("project-avatar")).toBeNull();
    });

    it("reads the version list only when it is this note's list", () => {
        const versions = [{ tsUpdatedAt: daysAgo(2) }];
        header(1, note(3, { tsEdited: daysAgo(5) }), {
            currentNoteVersions: versions,
            currentNoteVersionsKey: "1:999",
        }).unmount();
        header(1, note(3, { tsEdited: daysAgo(5) }), {
            currentNoteVersions: versions,
            currentNoteVersionsKey: "2:3",
        });
        expect(firstItem().textContent).toBe(edited("5 days ago"));
    });

    it("takes a newer version row of this note over an old local copy", () => {
        header(1, note(4, { tsEdited: undefined }), {
            currentNoteVersions: [{ tsUpdatedAt: daysAgo(2) }],
            currentNoteVersionsKey: "1:4",
        });
        expect(firstItem().textContent).toBe(edited("2 days ago"));
    });

    it("moves to just now when the note is saved, without new props", async () => {
        const open = note(5, { noteType: 2, projectId: 9, taskId: 8 });
        header(2, open);
        expect(firstItem().textContent).toBe(edited("3 days ago"));
        await act(async () => {
            await saveNote(open as never, { userId: "u1" } as never, "t", null);
        });
        expect(firstItem().textContent).toBe(edited(en.notes.history.relTime.justNow));
    });
});

describe("the edit time", () => {
    it("falls back to tsUpdated only when nothing better is known", () => {
        const moved = { noteId: 60, tsUpdated: daysAgo(1), tsEdited: daysAgo(9) };
        expect(noteEditedAt(2, moved)).toBe(moved.tsEdited);
        expect(noteEditedAt(2, { noteId: 60, tsUpdated: moved.tsUpdated })).toBe(moved.tsUpdated);
    });

    it("sorts by the last edit, not by tsUpdated", () => {
        const rows = [
            { noteId: 61, tsEdited: daysAgo(5), tsUpdated: daysAgo(1) },
            { noteId: 62, tsEdited: daysAgo(2), tsUpdated: daysAgo(8) },
        ];
        expect(sortByLastEdit(2, rows).map((r) => r.noteId)).toEqual([62, 61]);
    });
});

describe("the task's Notes tab", () => {
    const row = (noteId: number, days: number) =>
        note(noteId, { noteType: 2, projectId: 7, taskId: 42, tsEdited: daysAgo(days) });
    const titles = () =>
        Array.from(document.querySelectorAll("time")).map(
            (time) => time.parentElement?.textContent
        );

    it("lists newest first with the time on each row, and a saved note moves to the top", () => {
        const content = { id: 42, title: "T", project: { projectId: 7 }, attachments: [] };
        const useNM = {
            ensureNoteLists: vi.fn(),
            taskNoteMeta: [],
            chatNoteMeta: [],
            myNoteFolders: [],
            teamNoteFolders: [],
        } as unknown as NoteManagementState;
        render(
            <CssVarsProvider>
                <MemoryRouter>
                    <TaskTabBlock
                        editTargetComment={undefined}
                        isInEdit={false}
                        isLoadingTaskActivities={false}
                        myself={{ userId: "u1", teamId: "t1" } as never}
                        setEditTargetComment={vi.fn()}
                        setIsInEdit={vi.fn()}
                        setMyself={vi.fn()}
                        setTabIndex={vi.fn()}
                        setTaskCommentLines={vi.fn()}
                        setTaskComments={vi.fn()}
                        setTaskContent={vi.fn()}
                        setTaskUpdated={vi.fn()}
                        socket={null}
                        tabIndex={1}
                        taskActivities={[]}
                        taskActivitiesFailed={false}
                        taskCommentLines={0}
                        taskComments={[]}
                        tmpCurrentTaskContent={content as never}
                        useCM={{ allChats: [] } as never}
                        useNM={useNM}
                        useTEM={{ teamMembers: [] } as never}
                        useTM={{ allTasks: [] } as never}
                        useUISM={{} as never}
                        onAttachmentDeleted={vi.fn()}
                        onRetryTaskActivities={vi.fn()}
                        taskContent={content as never}
                        // The server sends them oldest-created first.
                        taskNotes={[row(71, 6), row(72, 2), row(73, 4)] as never}
                    />
                </MemoryRouter>
            </CssVarsProvider>
        );
        expect(titles()).toEqual([
            `Note 72${edited("2 days ago")}`,
            `Note 73${edited("4 days ago")}`,
            `Note 71${edited("6 days ago")}`,
        ]);

        act(() => recordNoteEdited(2, 71, new Date().toISOString()));
        expect(titles()[0]).toBe(`Note 71${edited(en.notes.history.relTime.justNow)}`);
    });
});
