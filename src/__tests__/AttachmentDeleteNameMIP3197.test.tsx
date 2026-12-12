/**
 * MIP-3197: the round X on an attachment tile is an icon alone, so a screen
 * reader needs its name from `aria-label`: which file the button deletes.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { TaskCreateAttachmentBlock } from "../features/tasks/components/contents/base/TaskCreateAttachmentBlock";
import { TaskTabBlock } from "../features/tasks/components/contents/base/TaskTabBlock";
import { ChatManagementState } from "../hooks/chats/useChatManagement";
import { UrlLinkModalProvider } from "../hooks/common/UrlLinkModalContext";
import { TeamManagementState } from "../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../hooks/common/useUIStateManagement";
import { NoteManagementState } from "../hooks/notes/useNoteManagement";
import { TaskManagementState } from "../hooks/tasks/useTaskManagement";
import { UserProps } from "../types/admin";
import { TaskProps } from "../types/tasks";

vi.mock("../features/tasks/components/contents/base/sub/TaskCommentList", () => ({
    TaskCommentList: () => <div data-testid="comment-list" />,
}));
vi.mock("../features/tasks/components/contents/base/sub/TaskCommentEditorBlock", () => ({
    TaskCommentEditorBlock: () => <div data-testid="comment-editor" />,
}));
vi.mock("../features/tasks/components/contents/base/sub/TaskActivityFeed", () => ({
    TaskActivityFeed: () => <div data-testid="activity-feed" />,
}));
vi.mock("../features/tasks/components/contents/base/sub/TaskProgressFeed", () => ({
    TaskProgressFeed: (props: { taskId: number; version: string; projectId: number | null }) => (
        <div
            data-project={props.projectId}
            data-task={props.taskId}
            data-testid="progress-feed"
            data-version={props.version}
        />
    ),
}));
const deleteTaskAttachment = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../features/tasks/services/deleteTaskAttachment", () => ({ deleteTaskAttachment }));
vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok" }),
    useOptionalAccessToken: () => "tok",
}));

beforeAll(() => {
    URL.createObjectURL = vi.fn(() => "blob:preview");
    URL.revokeObjectURL = vi.fn();
});
afterEach(cleanup);

const attachment = (id: number, name: string, type: string) => ({
    attachment_id: id,
    file: new File(["x"], name, { type }),
    name,
    type,
});

const panel = (task: TaskProps, setTaskContent: () => void) => (
    <CssVarsProvider>
        <MemoryRouter>
            <UrlLinkModalProvider value={{ openModalByHref: vi.fn() }}>
                <TaskTabBlock
                    editTargetComment={undefined}
                    isInEdit={false}
                    isLoadingTaskActivities={false}
                    myself={{ userId: "u1", teamId: "t1" } as UserProps}
                    setEditTargetComment={vi.fn()}
                    setIsInEdit={vi.fn()}
                    setMyself={vi.fn()}
                    setTabIndex={vi.fn()}
                    setTaskCommentLines={vi.fn()}
                    setTaskComments={vi.fn()}
                    setTaskContent={setTaskContent}
                    setTaskUpdated={vi.fn()}
                    socket={null}
                    tabIndex={2}
                    taskActivities={[]}
                    taskActivitiesFailed={false}
                    taskCommentLines={0}
                    taskComments={[]}
                    taskContent={task}
                    taskNotes={[]}
                    tmpCurrentTaskContent={task}
                    useCM={{ allChats: [] } as unknown as ChatManagementState}
                    useTEM={{} as unknown as TeamManagementState}
                    useUISM={{} as unknown as UIStateManagementState}
                    useNM={
                        {
                            tabsApi: { openTab: vi.fn() },
                            taskNoteMeta: [],
                            chatNoteMeta: [],
                            myNoteFolders: [],
                            teamNoteFolders: [],
                        } as unknown as NoteManagementState
                    }
                    useTM={
                        {
                            allTasks: [],
                            setIsTaskTableVisible: vi.fn(),
                        } as unknown as TaskManagementState
                    }
                    onAttachmentDeleted={vi.fn()}
                    onRetryTaskActivities={vi.fn()}
                />
            </UrlLinkModalProvider>
        </MemoryRouter>
    </CssVarsProvider>
);

describe("the delete button on an attachment tile", () => {
    it("is named after its file, on file and image tiles", () => {
        const setTaskContent = vi.fn();
        const report = attachment(-1, "report.pdf", "application/pdf");
        const photo = attachment(-2, "photo.png", "image/png");
        render(
            <CssVarsProvider>
                <TaskCreateAttachmentBlock
                    setTaskContent={setTaskContent}
                    taskContent={{ attachments: [report, photo] } as unknown as TaskProps}
                />
            </CssVarsProvider>
        );

        expect(screen.getByRole("button", { name: 'Delete "report.pdf"' })).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: 'Delete "photo.png"' }));
        expect(setTaskContent).toHaveBeenCalledWith({ attachments: [report] });
    });

    it("is named after its file in the task panel's Attachments tab", async () => {
        // Saved files (positive ids): the X is disabled while a file uploads.
        const report = attachment(1, "report.pdf", "application/pdf");
        const photo = attachment(2, "photo.png", "image/png");
        const task = {
            id: 42,
            title: "Ship it",
            displayId: "GEN-42",
            project: { projectId: 7, projectName: "Genos" },
            attachments: [report, photo],
        } as unknown as TaskProps;
        render(panel(task, vi.fn()));

        expect(screen.getByRole("button", { name: 'Delete "photo.png"' })).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: 'Delete "report.pdf"' }));
        await waitFor(() => expect(deleteTaskAttachment).toHaveBeenCalledWith(42, 1, "tok"));
    });
});
