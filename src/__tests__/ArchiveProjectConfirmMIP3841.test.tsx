/**
 * MIP-3841: "Archive project" in the project menu asks first, in the desktop header and in the
 * phone header. Unarchive acts at once.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { archiveProject, unarchiveProject } from "../features/archive/archiveApi";
import { setArchivedProjects } from "../features/archive/archiveState";
import { TaskHeader } from "../features/tasks/components/header/TaskHeader";
import { MobileTaskHome } from "../features/tasks/MobileTaskHome";

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "t" }) }));
vi.mock("../features/archive/archiveApi", () => ({
    archiveProject: vi.fn(async () => undefined),
    unarchiveProject: vi.fn(async () => undefined),
}));
vi.mock("../features/tasks/components/header/TaskSearchBar", () => ({
    TaskSearchBar: () => null,
}));
vi.mock("../features/tasks/TaskTable", () => ({ default: () => null, TaskTable: () => null }));

const PROJECT = { projectId: 7, projectName: "Apollo", projectTags: [], isPrivate: false };
const ME = { userId: "me", teamId: "t1" } as never;

const makePM = () => ({
    currentProject: PROJECT,
    teamProjects: [PROJECT],
    setTeamProjects: vi.fn(),
    setCurrentProject: vi.fn(),
    refreshProjectTasks: vi.fn(async () => undefined),
    setOpenCreateProject: vi.fn(),
});

const useTM = {
    allTasks: [],
    taskFieldRules: { projectId: 7, ownerUserId: "me" },
    isTaskDashboardVisible: false,
    isCreatingTask: { flag: false },
    setIsCreatingTask: vi.fn(),
    isTaskPreviewVisible: false,
    currentPreviewTask: null,
    currentPreviewTaskId: -1,
    currentPreviewKind: "task",
    handleCreateTask: vi.fn(),
    setOpenManageTags: vi.fn(),
    setTaskRouteHistory: vi.fn(),
    setCurrentTaskDetailData: vi.fn(),
} as never;

const desktop = () => (
    <TaskHeader
        myself={ME}
        setMyself={vi.fn()}
        socket={null}
        useCM={{ allChats: [] } as never}
        usePM={makePM() as never}
        useSM={{} as never}
        useTEM={{ teamMembers: [] } as never}
        useTM={useTM}
        useUISM={{} as never}
        onCloseTaskHome={vi.fn()}
        onCreateProject={vi.fn()}
        onDeleteProject={vi.fn()}
        onManageTags={vi.fn()}
    />
);

const phone = () => (
    <MobileTaskHome
        myself={ME}
        setMyself={vi.fn()}
        setOpenJoinProject={vi.fn()}
        socket={null}
        useCM={{ allChats: [] } as never}
        useNM={{ tabItems: [], selectedTabIndex: 0, currentNoteType: 0 } as never}
        usePM={makePM() as never}
        useSM={{} as never}
        useTEM={{} as never}
        useTM={useTM}
        useUISM={{} as never}
        isActiveRoute
        onCloseTaskHome={vi.fn()}
    />
);

const mount = (node: React.ReactElement) =>
    render(
        <MemoryRouter initialEntries={["/workspace/tasks/project/7"]}>
            <CssVarsProvider>{node}</CssVarsProvider>
        </MemoryRouter>
    );

const openMenu = () =>
    fireEvent.click(screen.getByTestId(/^More(Vert|Horiz)RoundedIcon$/).closest("button")!);

const pick = async (name: string) => {
    openMenu();
    fireEvent.click(await screen.findByRole("menuitem", { name }));
};

beforeEach(() => {
    vi.clearAllMocks();
    setArchivedProjects([]);
});

afterEach(() => {
    cleanup();
    setArchivedProjects([]);
});

describe.each([
    ["desktop header", desktop],
    ["phone header", phone],
])("Archive project in the %s", { timeout: 30_000 }, (_name, view) => {
    it("asks first, and archives nothing until confirmed", async () => {
        mount(view());
        await pick("Archive project");

        const dialog = await screen.findByRole("dialog");
        expect(dialog.textContent).toContain("Archive this project?");
        expect(dialog.textContent).toContain("Apollo");
        expect(archiveProject).not.toHaveBeenCalled();
        // Focus starts on Cancel, so an Enter by reflex keeps the project.
        expect(document.activeElement?.textContent).toBe("Cancel");
    });

    it("Cancel closes the dialog and archives nothing", async () => {
        mount(view());
        await pick("Archive project");
        fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));

        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(archiveProject).not.toHaveBeenCalled();
    });

    it("confirming archives the project once and closes the dialog", async () => {
        mount(view());
        await pick("Archive project");
        fireEvent.click(await screen.findByRole("button", { name: "Archive" }));

        await waitFor(() => expect(archiveProject).toHaveBeenCalledTimes(1));
        expect(archiveProject).toHaveBeenCalledWith("t", "t1", PROJECT);
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });

    it("Unarchive acts at once", async () => {
        setArchivedProjects([PROJECT as never]);
        mount(view());
        await pick("Unarchive project");

        await waitFor(() => expect(unarchiveProject).toHaveBeenCalledTimes(1));
        expect(screen.queryByRole("dialog")).toBeNull();
    });
});
