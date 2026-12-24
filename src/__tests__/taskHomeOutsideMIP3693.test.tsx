/**
 * MIP-3693: the Tasks home offers no "New task" and no milestone graph for a project the person is
 * not on, as the task table's header does (MIP-3620). A member of the project sees both.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { createTheme, THEME_ID, ThemeProvider } from "@mui/material/styles";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AvatarContextProvider } from "../components/ui/avatars/AvatarContext";
import { SprintSection } from "../features/tasks/components/dashboard/tabs/SprintSection";
import { TaskDashboard } from "../features/tasks/components/dashboard/TaskDashboard";

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "test-token" }),
    useOptionalAccessToken: () => "test-token",
}));
vi.mock("../features/today/briefingToday", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../features/today/briefingToday")>()),
    loadBriefingToday: vi.fn().mockResolvedValue({ status: "unavailable" }),
}));
vi.mock("../features/tasks/services/loadTaskVelocity", () => ({
    VELOCITY_MAX_TASK_IDS: 500,
    loadTaskVelocity: vi.fn().mockResolvedValue([]),
}));
vi.mock("../features/tasks/services/loadTeamTasks", () => ({
    loadTeamTasks: vi.fn().mockResolvedValue([]),
}));

afterEach(() => {
    cleanup();
    window.localStorage.clear();
});

const myself = { userId: "me", userName: "Me", teamId: "team1" } as never;
const context = {
    myself,
    setMyself: vi.fn(),
    teamMemberProfiles: {},
    setTeamMemberProfiles: vi.fn(),
    socket: null,
    useCM: { allChats: [] },
    useUISM: {},
} as never;
const materialTheme = createTheme({ cssVariables: true });

const renderHome = (isJoined: boolean, handleCreateTask = vi.fn()) => {
    const project = { projectId: 42, projectName: "Proj", isJoined, projectTags: [] };
    const props = {
        myself,
        setMyself: vi.fn(),
        socket: null,
        onCloseTaskHome: vi.fn(),
        useTM: {
            allTasks: [],
            fetchProjectTasks: vi.fn(),
            ensureProjectStatuses: vi.fn(),
            handleCreateTask,
            isTaskPreviewVisible: false,
            isCreatingTask: { flag: false },
        },
        usePM: { currentProject: project, teamProjects: [project] },
        useSM: {
            projectSprints: {},
            currentSprint: null,
            projectMilestones: {},
            setCurrentSprint: vi.fn(),
        },
        useCM: { allChats: [] },
        useTEM: { teamMemberProfiles: {} },
        useUISM: {},
    } as never as React.ComponentProps<typeof TaskDashboard>;
    render(
        <MemoryRouter initialEntries={["/workspace/tasks/project/42"]}>
            <CssVarsProvider>
                <ThemeProvider theme={{ [THEME_ID]: materialTheme }}>
                    <AvatarContextProvider value={context}>
                        <TaskDashboard {...props} />
                    </AvatarContextProvider>
                </ThemeProvider>
            </CssVarsProvider>
        </MemoryRouter>
    );
    fireEvent.click(screen.getByRole("tab", { name: /Project/ }));
};

const header = () => within(screen.getByTestId("task-dashboard-header"));
const emptyState = () => within(document.querySelector('[data-empty="home-no-tasks"]')!);
// The two buttons beside the sprint picker (MIP-3701).
const sprintButtons = () =>
    screen.queryAllByRole("button", { name: /^(Sprint settings|Manage sprints)$/ });

describe("Tasks home of a project the person is on", () => {
    it("offers New task in the header and in the empty state, and the milestone graph", () => {
        const handleCreateTask = vi.fn();
        renderHome(true, handleCreateTask);
        fireEvent.click(header().getByRole("button", { name: "New Task" }));
        fireEvent.click(emptyState().getByRole("button", { name: "New task" }));
        expect(handleCreateTask).toHaveBeenCalledTimes(2);
        expect(header().getByTestId("milestone-graph-button")).toBeInTheDocument();
    });
});

describe("Tasks home of a project the person is not on", () => {
    it("offers no New task and no milestone graph, and still says there are no tasks", () => {
        renderHome(false);
        expect(header().queryByRole("button", { name: "New Task" })).toBeNull();
        expect(header().queryByTestId("milestone-graph-button")).toBeNull();
        expect(emptyState().queryByRole("button")).toBeNull();
        // The ways out of the page stay.
        expect(header().getByRole("button", { name: "Task Table" })).toBeInTheDocument();
        expect(header().getByRole("button", { name: "Sprint Board" })).toBeInTheDocument();
    });
});

describe("The sprint buttons of the Tasks home's toolbar", () => {
    it("are both offered on a project the person is on", () => {
        renderHome(true);
        expect(sprintButtons()).toHaveLength(2);
    });

    it("are not offered on a project the person is not on, and the pickers stay", () => {
        renderHome(false);
        expect(sprintButtons()).toHaveLength(0);
        const toolbar = within(screen.getByTestId("task-dashboard-toolbar"));
        expect(toolbar.getByRole("combobox", { name: "Current Project" })).toBeInTheDocument();
    });
});

// The closed picker names the open project; its list holds only the person's own (MIP-3718).
describe("The project picker of the Tasks home's toolbar", () => {
    const picker = () => screen.getByRole("combobox", { name: "Current Project" });
    const listed = () => screen.queryAllByRole("option", { name: /Proj/, hidden: true });

    it("names a project the person is on, and lists it", () => {
        renderHome(true);
        expect(picker()).toHaveTextContent("Proj");
        fireEvent.mouseDown(picker());
        expect(listed()).toHaveLength(1);
    });

    it("names a project the person is not on, without listing it", () => {
        renderHome(false);
        expect(picker()).toHaveTextContent("Proj");
        fireEvent.mouseDown(picker());
        expect(listed()).toHaveLength(0);
    });
});

// The sprint part of the tab has its own empty state, with the same create button.
describe.each([
    ["a person who can create", vi.fn(), 1],
    ["a person who cannot", undefined, 0],
])("the sprint's empty state for %s", (_, handleCreateTask, buttons) => {
    it(`offers ${buttons} create button`, () => {
        render(
            <CssVarsProvider>
                <SprintSection
                    effectiveTasks={[]}
                    handleCreateTask={handleCreateTask}
                    recentTasks={[]}
                    selectedSprint={undefined as never}
                    sprintMilestones={[]}
                    sprintStats={{ closed: 0, total: 0, remaining: 0, milestones: 0 } as never}
                    useTM={{} as never}
                    onShowAllMilestones={vi.fn()}
                />
            </CssVarsProvider>
        );
        expect(emptyState().queryAllByRole("button")).toHaveLength(buttons);
    });
});
