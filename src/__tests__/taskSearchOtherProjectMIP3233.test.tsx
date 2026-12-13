/**
 * MIP-3233: picking a task of another project in the task search box asked the server for it in
 * the OPEN project, so the pane said "Couldn't open this task". The pick now carries the task's
 * own project, and another project's task opens through its address, as a pasted link does.
 */
import { useState } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TaskHeader } from "../features/tasks/components/header/TaskHeader";
import { TaskSearchBar } from "../features/tasks/components/header/TaskSearchBar";
import { useTaskRouting } from "../features/tasks/hooks/useTaskRouting";

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "t" }) }));
// The box's data: one row, of project 2.
vi.mock("../features/tasks/hooks/useTaskSearchBar", () => ({
    useTaskSearchBar: () => ({
        query: "",
        setQuery: vi.fn(),
        setActive: vi.fn(),
        options: [
            {
                taskId: 19,
                projectId: 2,
                projectName: "Q4 Roadmap",
                projectTags: [],
                title: "Billing & Plans Revamp",
                displayId: "Q4-1",
                status: { status: "Open" },
                section: "recent",
            },
        ],
        highlight: "",
        loading: false,
        loadingMore: false,
        error: false,
        loadMore: vi.fn(),
        isSearching: false,
        current: true,
    }),
}));

const loadTask = vi.fn(() => Promise.resolve());
const openProject = vi.fn();
const setPreviewTaskId = vi.fn();
const PROJECTS = [
    { projectId: 7, projectName: "Launch plan", isPrivate: false },
    { projectId: 2, projectName: "Q4 Roadmap", isPrivate: false },
];

const Harness = ({ openId }: { openId: number }) => {
    const [currentProject, setCurrentProject] = useState(
        PROJECTS.find((p) => p.projectId === openId)
    );
    const [taskId, setTaskId] = useState(-1);
    const [visible, setVisible] = useState(false);
    const usePM = {
        currentProject,
        teamProjects: PROJECTS,
        setCurrentProject,
        openProject: (p: (typeof PROJECTS)[number]) => {
            openProject(p.projectId);
            setCurrentProject(p);
        },
        refreshProjectTasks: vi.fn(),
    };
    const useTM = {
        isCreatingTask: { flag: false },
        handleCreateTask: vi.fn(),
        currentPreviewTaskId: taskId,
        currentPreviewKind: "task",
        currentPreviewMilestoneId: -1,
        currentPreviewTask: undefined,
        isTaskPreviewVisible: visible,
        setCurrentPreviewTaskId: (id: number) => {
            setPreviewTaskId(id);
            setTaskId(id);
        },
        setCurrentPreviewMilestoneId: vi.fn(),
        setIsTaskPreviewVisible: setVisible,
        loadTask,
    };
    useTaskRouting({ usePM: usePM as never, useTM: useTM as never, isActiveRoute: true });
    const { pathname } = useLocation();
    return (
        <>
            <output data-testid="path">{pathname}</output>
            <TaskHeader
                myself={{ userId: "u1", teamId: "t1" } as never}
                setMyself={vi.fn()}
                socket={null}
                useCM={{ allChats: [] } as never}
                usePM={usePM as never}
                useSM={{} as never}
                useTEM={{ teamMembers: [] } as never}
                useTM={useTM as never}
                useUISM={{} as never}
                onCloseTaskHome={vi.fn()}
                onCreateProject={vi.fn()}
                onDeleteProject={vi.fn()}
                onManageTags={vi.fn()}
            />
        </>
    );
};

const pick = async () => {
    await act(async () => {
        fireEvent.mouseDown(screen.getByRole("combobox"));
        screen.getByRole("combobox").focus();
    });
    await act(async () => {
        fireEvent.click(screen.getByRole("option", { name: /Billing & Plans Revamp/ }));
    });
};
const mount = (openId: number) =>
    render(
        <MemoryRouter initialEntries={[`/workspace/tasks/project/${openId}`]}>
            <CssVarsProvider>
                <Harness openId={openId} />
            </CssVarsProvider>
        </MemoryRouter>
    );

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("the task search box", () => {
    it("hands over the picked row's project with its task id", async () => {
        const openTask = vi.fn();
        render(
            <CssVarsProvider>
                <TaskSearchBar myself={{ teamId: "t1" }} openTask={openTask} projectId={7} />
            </CssVarsProvider>
        );
        await pick();
        expect(openTask).toHaveBeenCalledWith(19, 2);
    });

    it("opens a task of another project in that project, at its own address", async () => {
        mount(7);
        await pick();
        expect(screen.getByTestId("path").textContent).toBe("/workspace/tasks/project/2/task/19");
        expect(openProject).toHaveBeenCalledWith(2);
        expect(loadTask).toHaveBeenCalledTimes(1);
        expect(loadTask).toHaveBeenCalledWith(2, 19);
    });

    it("selects a task of the open project without leaving it", async () => {
        mount(2);
        await pick();
        expect(setPreviewTaskId).toHaveBeenCalledWith(19);
        expect(openProject).not.toHaveBeenCalled();
        expect(screen.getByTestId("path").textContent).toBe("/workspace/tasks/project/2");
    });
});
