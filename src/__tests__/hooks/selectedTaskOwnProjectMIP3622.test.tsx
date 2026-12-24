/**
 * MIP-3622: the selected task is loaded from its own project, which need not be the one open in
 * Tasks (a chat thread or a link selects a task of any project). Real hooks, mocked loader.
 */
import { createElement, type ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { loadSpecificTask } from "../../features/tasks/services/loadSpecificTask";
import { useProjectTaskManagement } from "../../hooks/common/useProjectTaskManagement";
import { TaskProps, TaskTableProps } from "../../types/tasks";

vi.mock("../../features/tasks/services/loadSpecificTask", () => ({
    loadSpecificTask: vi.fn(),
}));
vi.mock("../../features/tasks/services/loadTeamProjects", () => ({
    loadTeamProjects: vi.fn(async () => undefined),
}));
vi.mock("../../features/tasks/services/loadProjectTasks", () => {
    const load = vi.fn(async () => undefined);
    return { loadProjectTasks: load, loadProjectTasksAtBoot: load };
});
const idb = vi.hoisted(() => ({ rows: [] as unknown[] }));
vi.mock("../../features/tasks/services/popSpecificProjectTasks", () => ({
    popSpecificProjectTasks: vi.fn(async () => idb.rows),
}));
vi.mock("../../hooks/tasks/useSprintMilestoneManagement", () => {
    const stub = {
        loadConfigForProject: vi.fn(async () => undefined),
        loadSprintsForProject: vi.fn(async () => undefined),
        loadMilestonesForProject: vi.fn(async () => undefined),
        refreshMilestone: vi.fn(async () => undefined),
        initializeSprintMilestoneStates: vi.fn(),
        projectExtrasDemanded: true,
        demandProjectExtras: vi.fn(),
    };
    return { useSprintMilestoneManagement: () => stub };
});

const OPEN = 10;
const OTHER = 11;
const OWN = 20;

const taskIn = (id: number, projectId: number): TaskProps =>
    ({
        id,
        title: `Task ${id}`,
        priority: { priority: "High" },
        effortLevel: { level: "M" },
        status: { status: "Open" },
        updatedAt: "2026-11-01 10:00:00",
        tags: [],
        project: { projectId },
    }) as unknown as TaskProps;

const rowIn = (id: number, projectId: number): TaskTableProps =>
    ({
        id: String(id),
        title: `Task ${id}`,
        status: "Open",
        tags: [],
        updatedAt: "2026-11-01 10:00:00",
        projectId,
    }) as unknown as TaskTableProps;

const loader = vi.mocked(loadSpecificTask);
/** The projects asked for, for one task. */
const askedFor = (taskId: number) =>
    loader.mock.calls.filter((c) => c[2] === taskId).map((c) => c[1]);

const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(MemoryRouter, null, children);

const flush = () =>
    act(async () => {
        for (let i = 0; i < 4; i++) await Promise.resolve();
    });

const openProject = async (view: Awaited<ReturnType<typeof setup>>, projectId: number) => {
    act(() =>
        view.result.current.usePM.setCurrentProject({
            projectId,
            projectName: "P",
            projectTags: [],
        } as never)
    );
    await flush();
};

const setup = async () => {
    const view = renderHook(
        () =>
            useProjectTaskManagement({
                myself: { userId: "u1", teamId: "t1", userName: "Me", userEmail: "m@x.io" },
                accessToken: "token",
                currentTeamId: "",
            }),
        { wrapper }
    );
    await openProject(view, OPEN);
    loader.mockClear();
    return view;
};

const select = async (
    view: Awaited<ReturnType<typeof setup>>,
    taskId: number,
    projectId?: number
) => {
    act(() => view.result.current.useTM.setCurrentPreviewTaskId(taskId, projectId));
    await flush();
};

// The server answers only for the project the task is in.
const serverHas: Record<number, number> = { 50: OWN, 51: OPEN };

beforeEach(() => {
    vi.clearAllMocks();
    serverHas[50] = OWN;
    idb.rows = [];
    loader.mockImplementation((async (_me: unknown, projectId: number, taskId: number) =>
        serverHas[taskId] === projectId ? [taskIn(taskId, projectId)] : []) as never);
});

describe("the selected task is loaded from its own project (MIP-3622)", () => {
    it("a task selected with its project is asked for there", async () => {
        const view = await setup();

        await select(view, 50, OWN);

        expect(askedFor(50)).toEqual([OWN]);
        expect(view.result.current.useTM.currentPreviewTask?.id).toBe(50);
    });

    it("the task still shown when another project opens is asked for in its own", async () => {
        const view = await setup();
        await select(view, 50, OWN);
        loader.mockClear();

        await openProject(view, OTHER);

        expect(askedFor(50)).toEqual([OWN]);
    });

    it("a refresh of the selected task asks its own project", async () => {
        const view = await setup();
        await select(view, 50, OWN);
        loader.mockClear();

        await act(() => view.result.current.useTM.loadUpdatedTask(OPEN));

        expect(askedFor(50)).toEqual([OWN]);
    });

    it("the loaded task answers for a selection that names no project", async () => {
        const view = await setup();
        await select(view, 50, OWN);
        await select(view, 50);
        loader.mockClear();

        await openProject(view, OTHER);

        expect(askedFor(50)).toEqual([OWN]);
    });

    it("a table row answers with its project", async () => {
        const view = await setup();
        act(() => view.result.current.useTM.setAllTasks([rowIn(50, OWN)]));

        await select(view, 50);

        expect(askedFor(50)).toEqual([OWN]);
    });

    it("a name that matches the open project outranks an older copy", async () => {
        const view = await setup();
        await select(view, 50, OWN);
        // The task has moved since that copy was loaded, and a link to its new place is followed.
        serverHas[50] = OTHER;
        await select(view, 50, OTHER);
        loader.mockClear();

        await openProject(view, OTHER);

        expect(askedFor(50)).toEqual([OTHER]);
    });

    it("a task nothing is known about is asked for in the open project", async () => {
        const view = await setup();

        await select(view, 51);

        expect(askedFor(51)).toEqual([OPEN]);
    });

    it("the project named for one task is not used for the next", async () => {
        const view = await setup();
        await select(view, 50, OWN);

        await select(view, 51);

        expect(askedFor(51)).toEqual([OPEN]);
    });
});
