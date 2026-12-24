/**
 * MIP-3621: a milestone's assignee who is not on its project may read the milestone, and the
 * preview offers them nothing that writes to it. A member of the project sees every control.
 *
 * The REAL `TaskPreview` (milestone mode) and the REAL `TaskMainBlock` are mounted; each field
 * is a stub that says whether it was handed `disabled` / `readOnly`.
 */
import { act, useState } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DynamicURLManager } from "../features/tasks/components/contents/base/sub/DynamicURLManager";
import { TaskPreview } from "../features/tasks/components/contents/TaskPreview";
import { enFull as en } from "../i18n/locales/en/full";

type Pending = { url: string; resolve: (data: unknown) => void; reject: (e: unknown) => void };
const network = vi.hoisted(() => ({
    all: [] as { url: string }[],
    pending: [] as Pending[],
    token: "test-token",
}));

vi.mock("../services/api", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../services/api")>()),
    authApi: () => ({
        get: (url: string) =>
            new Promise((resolve, reject) => {
                network.all.push({ url });
                network.pending.push({ url, resolve: (data) => resolve({ data }), reject });
            }),
    }),
}));

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: network.token }),
    useOptionalAccessToken: () => null,
}));

// Reads of the IndexedDB task cache: always a miss, so the parent task goes to
// the network and shows up in the request list.
vi.mock("../db/services/task-full.service", () => ({
    getCachedFullTask: vi.fn(async () => undefined),
    cacheFullTask: vi.fn(async () => undefined),
}));

// GitHub lookups belong to MIP-967: they resolve at once and change nothing.
vi.mock("../features/integrations/services/github", () => ({
    tryLoadLinkedBranches: vi.fn(async () => null),
    tryLoadLinkedPulls: vi.fn(async () => null),
}));
vi.mock("../features/integrations/services/prStatusCache", () => ({
    getCachedOrFetchPrStatus: vi.fn(async () => null),
}));

// -------------------------------------------------------- stubbed leaves --

vi.mock("../features/tasks/components/contents/base/TaskTitleBlock", () => ({
    TaskTitleBlock: () => null,
}));
vi.mock("../features/tasks/components/contents/base/TaskCustomBarBlock", () => ({
    TaskCustomBarBlock: () => null,
}));
vi.mock("../features/tasks/diagram/components/LazyTaskDiagram", () => ({
    LazyTaskDiagram: () => null,
}));
vi.mock("../features/integrations/components/LinkedPrCard", () => ({
    LinkedPrCard: () => null,
}));
vi.mock("../components/ui/avatars/avatarWithStatus", () => ({ AvatarWithStatus: () => null }));
vi.mock("../features/tasks/sprint-milestone/components/MilestoneFolderPicker", () => ({
    MilestoneFolderPicker: () => null,
}));
vi.mock("../features/tasks/sprint-milestone/components/SprintMilestonePicker", () => ({
    SprintMilestonePicker: () => null,
}));
vi.mock("../features/tasks/components/modals/ModalManageTags", () => ({
    ModalManageTags: () => null,
}));
vi.mock("../features/tasks/components/contents/base/TaskDeliveriesBlock", () => ({
    // The deliveries the block was handed, so a test can see what landed.
    TaskDeliveriesBlock: (p: { deliveries?: unknown[] }) => (
        <div data-count={p.deliveries?.length ?? 0} data-testid="deliveries" />
    ),
}));

vi.mock("../features/tasks/services/loadSpecificTask", () => ({
    // The backing task's own copy: not under test, never answers.
    loadSpecificTask: vi.fn(() => new Promise(() => undefined)),
}));

const optionReads = vi.hoisted(() => ({ members: vi.fn(), projects: vi.fn(), tags: vi.fn() }));
vi.mock("../features/tasks/services/updateTaskAutoCompleteOptions", () => ({
    updateTeamMembersOptions: optionReads.members,
    updateProjectOptions: optionReads.projects,
    updateTagOptions: optionReads.tags,
}));

// The fields: each says whether it is read-only.
const field = vi.hoisted(
    () => (name: string) => (p: { disabled?: boolean; readOnly?: boolean }) => (
        <div data-readonly={String(!!(p.disabled || p.readOnly))} data-testid={`field-${name}`} />
    )
);
vi.mock("../features/tasks/components/autocompletes/ACProjectTags", () => ({
    ACProjectTags: field("tags"),
}));
vi.mock("../features/tasks/components/autocompletes/ACTaskEffortLevel", () => ({
    ACTaskEffortLevel: field("effort"),
}));
vi.mock("../features/tasks/components/autocompletes/ACTaskPriority", () => ({
    ACTaskPriority: field("priority"),
}));
vi.mock("../features/tasks/components/autocompletes/ACTaskStatus", () => ({
    ACTaskStatus: field("status"),
}));
vi.mock("../features/tasks/components/autocompletes/ACTeamProjects", () => ({
    ACTeamProjects: field("project"),
}));
vi.mock("../features/tasks/components/autocompletes/ACTeamUsers", () => ({
    ACTeamUsers: (p: { disabled?: boolean; isAssignee: boolean }) => (
        <div
            data-readonly={String(!!p.disabled)}
            data-testid={p.isAssignee ? "field-assignee" : "field-reporter"}
        />
    ),
}));
vi.mock("../features/tasks/components/autocompletes/MultiMemberPicker", () => ({
    MultiMemberPicker: field("collaborators"),
}));
vi.mock("../features/tasks/components/contents/base/sub/DynamicURLManager", () => ({
    DynamicURLManager: field("links"),
}));
vi.mock("../features/tasks/components/contents/base/sub/TaskDueDateInput", () => ({
    TaskDueDateInput: field("due-date"),
}));
vi.mock("../features/tasks/components/contents/base/sub/TaskStartDateInput", () => ({
    TaskStartDateInput: field("start-date"),
}));
vi.mock("../features/tasks/components/contents/base/CustomFieldsBlock", () => ({
    CustomFieldsBlock: () => null,
}));
vi.mock("../features/tasks/components/contents/base/TaskDependenciesBlock", () => ({
    isCurrentlyBlocked: () => false,
    TaskDependenciesBlock: () => null,
}));
vi.mock("../features/tasks/components/contents/base/TaskBodyBlock", () => ({
    TaskBodyBlock: field("description"),
}));
vi.mock("../features/tasks/components/contents/base/TaskTabBlock", () => ({
    // Stands for anything that changes the working copy without a field being used.
    TaskTabBlock: (p: {
        taskContent: Record<string, unknown>;
        setTaskContent: (next: unknown) => void;
        setTaskUpdated: (value: boolean) => void;
    }) => (
        <button
            type="button"
            onClick={() => {
                p.setTaskContent({ ...p.taskContent, links: [{ url: "https://example.com" }] });
                p.setTaskUpdated(true);
            }}
        >
            change the copy
        </button>
    ),
}));
// The real buttons wait for the project's lists, which this network never answers.
vi.mock("../features/tasks/components/statuses/QuickStatusButtons", () => ({
    QuickStatusButtons: () => <button data-testid="quick-status-button" type="button" />,
}));
vi.mock("../services/notifications/notificationsContextState", () => ({
    useNotificationsContext: () => null,
}));

// ------------------------------------------------------------------ host --

const PROJECT = { projectId: 7, projectName: "Proj", projectTags: [] };
const ME = { userId: "u1", teamId: "t1", userName: "Me", userEmail: "me@x.io" };
const TITLE = "Launch the new website";
const milestone = {
    milestoneId: 36210,
    taskId: 362100,
    displayId: "PRJ-1",
    projectId: PROJECT.projectId,
    teamId: "t1",
    sprintId: null,
    folderId: null,
    reporterId: null,
    reporter: null,
    title: TITLE,
    description: [],
    status: "Open",
    statusCode: null,
    priority: null,
    priorityCode: null,
    startDate: null,
    dueDate: null,
    tags: [],
    links: [],
    customFieldValues: {},
    collaborators: [],
    assignees: [],
    isDeleted: false,
    tsCreatedAt: "2026-12-01 10:00:00",
    tsUpdatedAt: "2026-12-01 10:00:00",
    tasksTotal: 2,
    tasksClosed: 1,
};

const stubBag = <T extends object>(base: T): T =>
    new Proxy(base, {
        get: (target, prop) => {
            if (prop in target) return (target as Record<string | symbol, unknown>)[prop];
            if (typeof prop === "symbol") return undefined;
            return () => undefined;
        },
    });

const saves = vi.fn(async () => null);

const Host = ({ joined }: { joined: boolean }) => {
    const [taskDependencies] = useState({});
    const project = { ...PROJECT, isJoined: joined };
    return (
        <TaskPreview
            myself={ME as never}
            setMyself={vi.fn()}
            socket={null}
            useCM={stubBag({ allChats: [] }) as never}
            useNM={stubBag({ taskNoteMeta: undefined }) as never}
            usePM={stubBag({ currentProject: project, teamProjects: [project] }) as never}
            useTEM={stubBag({ teamMemberProfiles: {}, teamMembers: [ME] }) as never}
            useUISM={stubBag({}) as never}
            useSM={
                stubBag({
                    projectMilestones: { [PROJECT.projectId]: [milestone] },
                    convertedMilestones: {},
                    projectSprints: {},
                    refreshMilestone: async () => milestone,
                    isMilestoneFavorited: () => false,
                    updateExistingMilestone: saves,
                }) as never
            }
            useTM={
                stubBag({
                    currentPreviewTask: undefined,
                    currentPreviewTaskId: -1,
                    currentPreviewKind: "milestone",
                    currentPreviewMilestoneId: milestone.milestoneId,
                    previewLoadFailedTaskId: null,
                    allTasks: [],
                    taskComments: [],
                    taskCommentLines: 1,
                    taskDependencies,
                }) as never
            }
        />
    );
};

const mount = async (joined: boolean) => {
    const view = render(
        <MemoryRouter initialEntries={["/workspace/tasks/project/7/milestone/36210"]}>
            <CssVarsProvider>
                <Host joined={joined} />
            </CssVarsProvider>
        </MemoryRouter>
    );
    await act(async () => {
        for (let i = 0; i < 5; i += 1) await Promise.resolve();
    });
    return view;
};

afterEach(() => {
    cleanup();
    saves.mockClear();
});

const FIELDS = [
    "assignee",
    "reporter",
    "collaborators",
    "project",
    "tags",
    "status",
    "priority",
    "effort",
    "due-date",
    "description",
];
const menu = en.tasks.preview.menu;
const WRITES = [
    menu.newTask,
    menu.manageTags,
    menu.convertToTask,
    menu.deleteMilestone,
    menu.askGenos,
    en.tasks.sidebar.addToFavorites,
    en.chat.messageActions.remindMe,
];

describe.each([
    ["a member of the project", true],
    ["an assignee outside the project", false],
])("the milestone preview for %s", (_, member) => {
    it("fields and description", async () => {
        await mount(member);
        for (const name of FIELDS) {
            expect([name, screen.getByTestId(`field-${name}`).dataset.readonly]).toEqual([
                name,
                String(!member),
            ]);
        }
    });

    it("an empty link list has a row only where a link can be added", async () => {
        await mount(member);
        expect(!!screen.queryByTestId("field-links")).toBe(member);
    });

    it("title, status buttons and the milestone graph", async () => {
        await mount(member);
        expect(
            !!screen.queryByRole("textbox", { name: en.tasks.titleBlock.titlePlaceholder })
        ).toBe(member);
        expect(member ? screen.getByDisplayValue(TITLE) : screen.getByText(TITLE)).toBeTruthy();
        expect(screen.queryAllByTestId("quick-status-button").length > 0).toBe(member);
        expect(!!screen.queryByTestId("AccountTreeRoundedIcon")).toBe(member);
    });

    it("menu", async () => {
        await mount(member);
        fireEvent.click(screen.getByLabelText(en.common.ui.moreMenu.ariaLabel));
        for (const name of WRITES) {
            expect([name, !!screen.queryByRole("menuitem", { name })]).toEqual([name, member]);
        }
        expect(screen.getByRole("menuitem", { name: menu.copyMilestoneLink })).toBeTruthy();
    });

    it("a changed working copy is saved only for a member", async () => {
        await mount(member);
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: "change the copy" }));
        });
        expect(saves.mock.calls.length > 0).toBe(member);
    });
});

it("counts the milestone's tasks from the server for someone who cannot list them", async () => {
    await mount(false);
    expect(screen.getByText(/2 total/)).toBeTruthy();
});

describe("milestone links", () => {
    it.each([
        ["a member", false],
        ["a read-only view", true],
    ])("open for %s, and are changed only by a member", async (_, readOnly) => {
        const { DynamicURLManager: Real } = await vi.importActual<{
            DynamicURLManager: typeof DynamicURLManager;
        }>("../features/tasks/components/contents/base/sub/DynamicURLManager");
        render(
            <CssVarsProvider>
                <Real
                    readOnly={readOnly}
                    taskContent={
                        {
                            id: 1,
                            links: [{ url: "https://example.com/spec", title: "The spec" }],
                        } as never
                    }
                />
            </CssVarsProvider>
        );
        expect(screen.getByRole("link", { name: "The spec" })).toBeTruthy();
        expect(!!screen.queryByTestId("EditIcon")).toBe(!readOnly);
        expect(!!screen.queryByTestId("DeleteIcon")).toBe(!readOnly);
        expect(!!screen.queryByText(en.tasks.dynamicUrl.addLinkButton)).toBe(!readOnly);
    });
});
