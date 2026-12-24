/**
 * MIP-3620: a person who holds a task of a project they are not on gets no create buttons, no sub
 * tasks section and read-only pickers. A member of the project sees every control.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SprintBoard } from "../features/tasks/components/board/SprintBoard";
import { TaskDependenciesBlock } from "../features/tasks/components/contents/base/TaskDependenciesBlock";
import { TaskMainBlock } from "../features/tasks/components/contents/base/TaskMainBlock";
import { TaskSubTasksBlock } from "../features/tasks/components/contents/base/TaskSubTasksBlock";
import { TaskTitleBlock } from "../features/tasks/components/contents/base/TaskTitleBlock";
import { TaskHeader } from "../features/tasks/components/header/TaskHeader";
import { useIsOutsideProject } from "../features/tasks/hooks/useIsOutsideProject";
import { MobileTaskHome } from "../features/tasks/MobileTaskHome";
import { enFull as en } from "../i18n/locales/en/full";

const network = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("../services/api", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../services/api")>()),
    authApi: () => ({ get: network.get }),
}));
vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "t" }),
    useOptionalAccessToken: () => "t",
}));
vi.mock("../services/notifications/notificationsContextState", () => ({
    useNotificationsContext: () => ({
        isTargetMutedByKey: () => false,
        muteTarget: vi.fn(),
        unmuteTarget: vi.fn(),
    }),
}));
vi.mock("../features/tasks/diagram/components/LazyTaskDiagram", () => ({
    LazyTaskDiagram: () => null,
}));
vi.mock("../features/tasks/MobileTaskList", () => ({ MobileTaskList: () => null }));
vi.mock("../features/tasks/components/header/TaskSearchBar", () => ({
    TaskSearchBar: () => null,
}));
vi.mock("../features/tasks/components/sidebar/TaskSidebarMain", () => ({
    TaskSidebar: () => null,
}));

// The board's columns, each saying whether it offers the quick add.
vi.mock("../features/tasks/components/board/SprintBoardColumn", () => ({
    COLUMN_MIN_WIDTH: 240,
    SprintBoardColumn: (p: { onQuickAddClick?: () => void }) =>
        p.onQuickAddClick ? <button data-testid="quick-add-plus" type="button" /> : null,
}));
vi.mock("../features/tasks/components/table/TaskFilterMenu", () => ({
    TaskFilterMenu: () => null,
}));

// The pickers of the task's fields: each says whether it is read-only.
const picker = vi.hoisted(() => (name: string) => (p: { disabled?: boolean }) => (
    <div data-readonly={String(!!p.disabled)} data-testid={name} />
));
vi.mock("../features/tasks/components/autocompletes/MultiMemberPicker", () => ({
    MultiMemberPicker: picker("collaborators"),
}));
vi.mock("../features/tasks/components/autocompletes/ACProjectTags", () => ({
    ACProjectTags: picker("tags"),
}));
vi.mock("../features/tasks/sprint-milestone/components/SprintMilestonePicker", () => ({
    SprintMilestonePicker: picker("sprint-milestone"),
}));
vi.mock("../features/tasks/sprint-milestone/components/MilestoneFolderPicker", () => ({
    MilestoneFolderPicker: picker("folder"),
}));
vi.mock("../features/tasks/components/autocompletes/ACTaskEffortLevel", () => ({
    ACTaskEffortLevel: () => null,
}));
vi.mock("../features/tasks/components/autocompletes/ACTaskPriority", () => ({
    ACTaskPriority: () => null,
}));
vi.mock("../features/tasks/components/autocompletes/ACTaskStatus", () => ({
    ACTaskStatus: () => null,
}));
vi.mock("../features/tasks/components/autocompletes/ACTeamProjects", () => ({
    ACTeamProjects: () => null,
}));
vi.mock("../features/tasks/components/autocompletes/ACTeamUsers", () => ({
    ACTeamUsers: () => null,
}));
vi.mock("../components/ui/avatars/avatarWithStatus", () => ({ AvatarWithStatus: () => null }));
vi.mock("../features/tasks/components/contents/base/CustomFieldsBlock", () => ({
    CustomFieldsBlock: () => null,
}));
vi.mock("../features/tasks/components/contents/base/sub/DynamicURLManager", () => ({
    DynamicURLManager: () => null,
}));
vi.mock("../features/tasks/components/contents/base/sub/TaskDueDateInput", () => ({
    TaskDueDateInput: () => null,
}));
vi.mock("../features/tasks/components/contents/base/sub/TaskStartDateInput", () => ({
    TaskStartDateInput: () => null,
}));

afterEach(() => {
    cleanup();
    network.get.mockReset();
});

const OTHER = { projectId: 1, projectName: "Other", isJoined: true, projectTags: [] };
const onProject = { projectId: 7, projectName: "P", isJoined: true, projectTags: [] };
const offProject = { projectId: 7, projectName: "P", isJoined: false, projectTags: [] };
const lists = {
    member: [OTHER, onProject],
    holder: [OTHER, offProject],
};
const myself = { userId: "u1", teamId: "t1" } as never;
const task = {
    id: 42,
    rootTaskId: 42,
    parentTaskId: null,
    milestoneId: null,
    title: "A task",
    project: { projectId: 7, projectName: "P" },
    status: { status: "Open" },
    tags: [],
    collaborators: [],
    links: [],
    body: [],
} as never;

const wrap = (node: React.ReactNode) =>
    render(
        <MemoryRouter initialEntries={["/workspace/tasks/project/7"]}>
            <CssVarsProvider>{node}</CssVarsProvider>
        </MemoryRouter>
    );

describe("useIsOutsideProject", () => {
    it.each([
        ["a member", lists.member, false],
        ["a holder", lists.holder, true],
        ["a list not read yet", [], false],
    ])("answers from the project list for %s, asking nothing", (_, projects, outside) => {
        const { result } = renderHook(() => useIsOutsideProject(7, projects));
        expect(result.current).toBe(outside);
        expect(network.get).not.toHaveBeenCalled();
    });

    it.each([404, 403])("says outside for an unlisted project that answers %s", async (status) => {
        network.get.mockRejectedValue({ isAxiosError: true, response: { status } });
        const { result } = renderHook(() => useIsOutsideProject(7, [OTHER]));
        await waitFor(() => expect(result.current).toBe(true));
        expect(network.get.mock.calls[0][0]).toBe("/projects/7/statuses/");
    });

    it.each([
        ["answers", () => network.get.mockResolvedValue({ data: {} })],
        ["cannot be reached", () => network.get.mockRejectedValue(new Error("offline"))],
    ])("changes nothing for an unlisted project that %s", async (_, answer) => {
        answer();
        const { result } = renderHook(() => useIsOutsideProject(7, [OTHER]));
        await waitFor(() => expect(network.get).toHaveBeenCalled());
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(result.current).toBe(false);
    });
});

describe.each([
    ["member", true],
    ["holder", false],
] as const)("controls for a %s", (who, shown) => {
    const usePM = {
        teamProjects: lists[who],
        currentProject: who === "member" ? onProject : offProject,
    } as never;

    const present = (node: unknown) => expect(!!node).toBe(shown);

    it("table header: New task, the milestone graph and the create menu items", () => {
        wrap(
            <TaskHeader
                myself={myself}
                setMyself={vi.fn()}
                socket={null}
                useCM={{ allChats: [] } as never}
                usePM={usePM}
                useSM={{} as never}
                useTEM={{ teamMembers: [] } as never}
                useTM={{ taskFieldRules: null, isCreatingTask: { flag: false } } as never}
                useUISM={{} as never}
                onCloseTaskHome={vi.fn()}
                onCreateProject={vi.fn()}
                onDeleteProject={vi.fn()}
                onManageTags={vi.fn()}
            />
        );
        present(screen.queryByRole("button", { name: en.tasks.header.taskButton }));
        present(screen.queryByTestId("milestone-graph-button"));
        fireEvent.click(screen.getByLabelText("More options"));
        const h = en.tasks.header;
        present(screen.queryByRole("menuitem", { name: h.newMilestoneMenuItem }));
        present(screen.queryByRole("menuitem", { name: h.manageTagsMenuItem }));
        present(screen.queryByRole("menuitem", { name: en.tasks.importCsv.menuItem }));
        expect(screen.getByRole("menuitem", { name: h.newProjectMenuItem })).toBeTruthy();
    });

    it("phone header: New task and the create menu items", () => {
        wrap(
            <MobileTaskHome
                myself={myself}
                setMyself={vi.fn()}
                setOpenJoinProject={vi.fn()}
                socket={null}
                useCM={{ allChats: [] } as never}
                useNM={{ tabItems: [], selectedTabIndex: 0 } as never}
                usePM={usePM}
                useSM={{} as never}
                useTEM={{} as never}
                useUISM={{} as never}
                useTM={
                    {
                        taskFieldRules: null,
                        isCreatingTask: { flag: false },
                        setIsCreatingTask: vi.fn(),
                    } as never
                }
                isActiveRoute
                onCloseTaskHome={vi.fn()}
            />
        );
        present(screen.queryByRole("button", { name: en.tasks.mobile.createTask }));
        fireEvent.click(screen.getByRole("button", { name: en.common.ui.moreMenu.ariaLabel }));
        present(screen.queryByRole("menuitem", { name: en.tasks.tooltips.openMilestoneGraph }));
        present(screen.queryByRole("menuitem", { name: en.tasks.mobile.manageTags }));
        present(screen.queryByRole("menuitem", { name: en.tasks.importCsv.menuItem }));
        expect(screen.getByRole("menuitem", { name: en.tasks.mobile.newProject })).toBeTruthy();
    });

    it("board: the quick add", () => {
        wrap(
            <SprintBoard
                myself={myself}
                setTeamMembers={vi.fn()}
                teamMemberProfiles={{}}
                teamMembers={[]}
                usePM={usePM}
                useSM={{ projectMilestones: {}, projectSprints: {} } as never}
                useTM={
                    {
                        allTasks: [],
                        setAllTasks: vi.fn(),
                        tableMilestoneFilterId: null,
                        setCurrentPreviewTask: vi.fn(),
                        isLoadingTasks: false,
                    } as never
                }
            />
        );
        present(screen.queryByTestId("quick-add-plus"));
    });

    it("task title: the task graph and the create menu items", () => {
        wrap(
            <TaskTitleBlock
                isPreviewMode={true}
                myself={myself}
                setTaskTitle={vi.fn()}
                taskContent={task}
                taskTitle="A task"
                useCM={{} as never}
                useNM={{ taskNoteMeta: [] } as never}
                usePM={usePM}
                useSM={{} as never}
                useTM={{ isCreatingTask: { flag: false } } as never}
                useUISM={{} as never}
                onDeleteTask={vi.fn()}
            />
        );
        present(screen.queryByTestId("AccountTreeRoundedIcon"));
        fireEvent.click(screen.getAllByLabelText("More options")[0]);
        const m = en.tasks.titleBlock.menu;
        for (const name of [m.newTask, m.newSubTask, m.manageTags, m.convertToMilestone]) {
            present(screen.queryByRole("menuitem", { name }));
        }
        expect(screen.getByRole("menuitem", { name: m.copyTaskLink })).toBeTruthy();
    });

    it("sub tasks: the section", () => {
        network.get.mockReturnValue(new Promise(() => undefined));
        wrap(
            <TaskSubTasksBlock
                currentTaskContent={task}
                myself={myself}
                SectionHeader={({ children }: { children: React.ReactNode }) => <>{children}</>}
                setMyself={vi.fn()}
                socket={null}
                useCM={{} as never}
                usePM={usePM}
                useTEM={{ teamMemberProfiles: {} } as never}
                useTM={{} as never}
                useUISM={{} as never}
            />
        );
        present(screen.queryByText(en.tasks.subTasks.title));
    });

    it("task fields: the pickers that write to the project", () => {
        const field = (isMilestone: boolean) => (
            <TaskMainBlock
                assignee={null}
                isMilestone={isMilestone}
                isOpenProjectList={false}
                isOpenTagList={false}
                isOpenTeamMembersList={false}
                isPreviewMode={true}
                isSubTask={false}
                myself={myself}
                projectTags={[]}
                reporter={null}
                setAssignee={vi.fn()}
                setIsOpenProjectList={vi.fn()}
                setIsOpenTagList={vi.fn()}
                setIsOpenTeamMembersList={vi.fn()}
                setMyself={vi.fn()}
                setReporter={vi.fn()}
                setTaskContent={vi.fn()}
                socket={null}
                taskContent={task}
                useCM={{} as never}
                usePM={usePM}
                useSM={{} as never}
                useTEM={{ teamMemberProfiles: {} } as never}
                useTM={{ taskDependencies: {}, taskFieldRules: null } as never}
                useUISM={{} as never}
                onDeleteTask={vi.fn()}
            />
        );
        const view = wrap(field(true));
        for (const id of ["collaborators", "tags", "sprint-milestone", "folder"]) {
            expect(screen.getByTestId(id).dataset.readonly).toBe(String(!shown));
        }
        view.unmount();
    });

    it("dependencies: add and remove", () => {
        const ref = {
            dependencyId: 1,
            otherTaskId: 9,
            displayId: "P-9",
            projectId: 7,
            projectName: "P",
            title: "Downstream work",
            status: { code: 0, status: "Open", color: "#000", textColor: "#fff" },
            assigneeUserId: null,
            isMilestone: false,
        };
        const block = (blocking: (typeof ref)[]) => (
            <TaskDependenciesBlock
                isPreviewMode={true}
                myself={myself}
                taskContent={task}
                usePM={usePM}
                useTM={{ taskDependencies: { 42: { blocking, blockedBy: [] } } } as never}
            />
        );
        const d = en.tasks.dependencies;
        const view = wrap(block([ref]));
        expect(screen.getByText("Downstream work")).toBeTruthy();
        present(screen.queryByRole("button", { name: d.removeChipTooltip }));
        present(
            screen.queryByRole("button", {
                name: d.addRowTooltip.replace("{label}", d.blockingLabel),
            })
        );
        view.unmount();
        // With none, there is only the button that adds one.
        wrap(block([]));
        present(screen.queryByText(d.addCta));
        present(screen.queryByText(d.sectionLabel));
    });
});

describe("milestone folder picker", () => {
    it.each([
        ["read-only", true, 0],
        ["editable", false, 1],
    ])("reads the project's folders only when it can be used: %s", async (_, disabled, reads) => {
        const { MilestoneFolderPicker } = await vi.importActual<
            typeof import("../features/tasks/sprint-milestone/components/MilestoneFolderPicker")
        >("../features/tasks/sprint-milestone/components/MilestoneFolderPicker");
        const loadFoldersForProject = vi.fn(async () => []);
        wrap(
            <MilestoneFolderPicker
                disabled={disabled}
                folderId={null}
                projectId={7}
                useSM={
                    { projectFolders: {}, projectMilestones: {}, loadFoldersForProject } as never
                }
                onChangeFolder={vi.fn()}
            />
        );
        expect(loadFoldersForProject).toHaveBeenCalledTimes(reads);
    });
});
