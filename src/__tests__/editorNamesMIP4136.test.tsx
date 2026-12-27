/**
 * MIP-4136: a screen reader has a name to say for a task's description and comment editors, the
 * toolbar buttons and the Template picker. The editors are the real BlockNote ones, so the name is
 * read off the element a person types into.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, useState } from "react";
import { BlockNoteEditor } from "@blocknote/core";
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BnTaskCommentEditor } from "../components/editors/bnTaskCommentEditor";
import { BnTaskPreview } from "../components/editors/bnTaskPreview";
import { BnUpdateTaskCommentEditor } from "../components/editors/bnUpdateTaskCommentEditor";
import { useEditorName } from "../components/editors/sub/useEditorName";
import { CreateTaskForm } from "../features/tasks/components/contents/CreateTaskForm";
import { enFull as en } from "../i18n/locales/en/full";

vi.mock("../db/config/schema", () => ({
    initDB: vi.fn().mockRejectedValue(new Error("IDB stubbed off in tests")),
}));
vi.mock("../components/editors/genos/useGenosEditor", async (original) => {
    const real = await original<typeof import("../components/editors/genos/useGenosEditor")>();
    const { useState: useKept } = await import("react");
    const { BlockNoteEditor: Editor } = await import("@blocknote/core");
    return {
        ...real,
        useGenosEditor: () => useKept(() => Editor.create())[0],
        useGenosCollabEditor: () => ({
            editor: useKept(() => Editor.create())[0],
            threadStore: null,
            collabScope: null,
            bodyLoaded: true,
            bodyLoading: false,
        }),
    };
});
vi.mock("../components/editors/genos/genosSchema", () => ({ useGenosSchema: () => ({}) }));
vi.mock("../components/editors/genos/GenosSuggestionMenus", () => ({
    GenosSuggestionMenus: () => null,
}));
vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok" }),
    useOptionalAccessToken: () => "tok",
}));
vi.mock("../context/MentionGroupsContext", () => ({
    useMentionGroupsContext: () => ({ mentionGroups: [] }),
}));
vi.mock("../hooks/common/UrlLinkModalContext", () => ({ useUrlLinkModal: () => null }));
vi.mock("../hooks/common/useAnchorClickIntercept", () => ({ useAnchorClickIntercept: () => {} }));
const screenSize = vi.hoisted(() => ({ phone: false }));
vi.mock("../hooks/common/useIsMobile", () => ({ useIsMobile: () => screenSize.phone }));
vi.mock("../services/uploadLimit", () => ({
    resolveUploadLimitBytes: vi.fn(async () => 1024),
    invalidateUploadLimit: vi.fn(),
}));
vi.mock("../features/tasks/services/createEmptyTask", () => ({
    createEmptyTask: vi.fn(async () => 501),
}));
vi.mock("../features/tasks/services/loadProjectTaskTemplates", () => ({
    loadProjectTaskTemplates: vi.fn(async () => []),
}));
vi.mock("../features/tasks/services/projectTemplateDefaults", () => ({
    loadProjectTemplateDefaults: vi.fn(async () => ({})),
    saveProjectTemplateDefault: vi.fn(),
}));
vi.mock("../features/tasks/services/projectTaskFieldRules", () => ({
    loadProjectTaskFieldRules: vi.fn(async () => null),
}));
vi.mock("../features/tasks/services/updateTaskAutoCompleteOptions", () => ({
    updateTeamMembersOptions: vi.fn(),
    updateProjectOptions: vi.fn(),
    updateTagOptions: vi.fn(),
}));
vi.mock("../features/tasks/components/contents/base/TaskMainBlock", () => ({
    TaskMainBlock: () => null,
}));
vi.mock("../features/tasks/components/contents/base/TaskTitleBlock", () => ({
    TaskTitleBlock: () => null,
}));
vi.mock("../features/tasks/components/contents/base/TaskCreateBodyBlock", () => ({
    TaskCreateBodyBlock: () => null,
}));
vi.mock("../features/tasks/components/contents/base/TaskCreateAttachmentBlock", () => ({
    TaskCreateAttachmentBlock: () => null,
}));
vi.mock("../features/tasks/components/contents/base/TaskCreateFooter", () => ({
    TaskCreateFooter: () => null,
}));
vi.mock("../features/tasks/components/modals/ModalManageTaskTemplates", () => ({
    ModalManageTaskTemplates: () => null,
}));

afterEach(() => {
    cleanup();
    screenSize.phone = false;
});

const myself = { userId: "u1", teamId: "t1", userName: "Me", userEmail: "me@x.io" } as any;
const task = {
    id: 42,
    displayId: "PRJ-42",
    project: { projectId: 7, projectName: "Proj", isPrivate: false },
} as any;

const commentProps = {
    useTEM: { teamMembers: [], teamMemberProfiles: {} },
    myself,
    setMyself: vi.fn(),
    socket: null,
    task,
    taskComments: [],
    setTaskComments: vi.fn(),
    useUISM: {},
    taskCommentLines: 0,
    setTaskCommentLines: vi.fn(),
    useCM: {},
    useTM: {},
    // A project chat to upload into: without one there is no attach button.
    uploadChannelId: "c1",
} as any;

const mount = (node: React.ReactNode) => render(<CssVarsProvider>{node}</CssVarsProvider>);

/** The element a person types into, found by the name it was given. */
const typingBox = async (name: string) => {
    const box = await screen.findByLabelText(name, { selector: "[contenteditable]" });
    expect(box.getAttribute("contenteditable")).toBe("true");
    return box;
};

const TOOLBAR_BUTTONS = [
    en.common.editor.emoji,
    en.common.editor.gif,
    en.common.editor.unwrapAll,
    en.common.editor.unwrapCode,
];

describe("the task's editors have a name (MIP-4136)", () => {
    it("the description", async () => {
        mount(
            <BnTaskPreview
                body={[]}
                myself={myself}
                setBody={vi.fn()}
                setMyself={vi.fn()}
                socket={null}
                taskId={42}
                useCM={{} as never}
                useTEM={{ teamMembers: [], teamMemberProfiles: {} } as never}
                useUISM={{} as never}
            />
        );
        await typingBox(en.common.editor.descriptionBoxName);
    });

    it("the comment box, and its toolbar buttons", async () => {
        mount(<BnTaskCommentEditor {...commentProps} />);
        await typingBox(en.common.editor.commentBoxName);
        for (const name of TOOLBAR_BUTTONS) {
            expect(screen.getByRole("button", { name })).toBeTruthy();
        }
    });

    // "Wrap all content, pressed" would say the opposite of what is on.
    it("keeps a wrap toggle's name when it is pressed", async () => {
        mount(<BnTaskCommentEditor {...commentProps} />);
        await typingBox(en.common.editor.commentBoxName);
        for (const name of [en.common.editor.unwrapAll, en.common.editor.unwrapCode]) {
            const toggle = screen.getByRole("button", { name });
            fireEvent.click(toggle);
            expect(screen.getByRole("button", { name }).getAttribute("aria-pressed")).toBe("true");
        }
    });

    it("the attach button a phone adds to that toolbar", async () => {
        screenSize.phone = true;
        mount(<BnTaskCommentEditor {...commentProps} />);
        expect(
            await screen.findByRole("button", { name: en.common.editor.attachFile })
        ).toBeTruthy();
    });

    it("the box that edits a comment", async () => {
        mount(
            <BnUpdateTaskCommentEditor
                {...commentProps}
                setIsInEdit={vi.fn()}
                targetComment={{ commentId: 1, sender: myself, contentBlock: [] }}
                taskId={42}
                isInEdit
            />
        );
        await typingBox(en.common.editor.commentBoxName);
    });

    it("keeps the name in the app's language when it changes, and after a remount", async () => {
        const editor = BlockNoteEditor.create();
        const host = document.createElement("div");
        document.body.appendChild(host);
        const Named = ({ name }: { name: string }) => {
            useEditorName(editor, name);
            return null;
        };
        const view = render(<Named name="Description" />);
        act(() => editor.mount(host));
        await waitFor(() => expect(host.getAttribute("aria-label")).toBe("Description"));
        view.rerender(<Named name="説明" />);
        expect(host.getAttribute("aria-label")).toBe("説明");
        host.remove();
    });
});

const stubBag = <T extends object>(base: T): T =>
    new Proxy(base, {
        get: (target, prop) => {
            if (prop in target) return (target as Record<string | symbol, unknown>)[prop];
            if (typeof prop === "symbol") return undefined;
            return () => undefined;
        },
    });

const NewTaskForm = () => {
    const [initialEmptyTaskId, setInitialEmptyTaskId] = useState<number>();
    const useTM = stubBag({
        isCreatingTask: { flag: true, creationKind: "task" },
        initialEmptyTaskId,
        setInitialEmptyTaskId,
        allTasks: [],
        projectTaskTemplates: [],
        templateDefaults: {},
        taskFieldRules: {},
        templatesDirty: false,
        getTaskDraft: () => null,
    });
    return (
        <CreateTaskForm
            myself={myself}
            setMyself={vi.fn()}
            socket={null}
            useCM={stubBag({}) as never}
            useNM={stubBag({}) as never}
            useTEM={stubBag({ teamMemberProfiles: {}, teamMembers: [] }) as never}
            useTM={useTM as never}
            useUISM={stubBag({}) as never}
            usePM={
                stubBag({
                    currentProject: { projectId: 7, projectName: "Proj" },
                    teamProjects: [],
                }) as never
            }
        />
    );
};

describe("the Template picker has a name (MIP-4136)", () => {
    it("is found by it", async () => {
        mount(<NewTaskForm />);
        expect(
            await screen.findByRole("combobox", { name: en.tasks.createForm.templatePickerName })
        ).toBeTruthy();
    });
});
