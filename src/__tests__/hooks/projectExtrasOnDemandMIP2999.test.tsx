/**
 * MIP-2999: the sprint config, sprint list and milestone list of the open project are read when
 * something shows them (a task page, a task or milestone preview, the create form), not on every
 * page that has a current project.
 */
import { createElement, type ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { MemoryRouter, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { emitTasksBulkChanged } from "../../features/tasks/services/taskEvents";
import { useProjectTaskManagement } from "../../hooks/common/useProjectTaskManagement";
import { useDemandProjectExtras } from "../../hooks/tasks/useDemandProjectExtras";

vi.mock("../../features/tasks/services/loadTeamProjects", () => ({
    loadTeamProjects: vi.fn(async () => undefined),
}));
vi.mock("../../features/tasks/services/loadProjectTasks", () => {
    const load = vi.fn(async () => undefined);
    return { loadProjectTasks: load, loadProjectTasksAtBoot: load };
});
vi.mock("../../features/tasks/services/popSpecificProjectTasks", () => ({
    popSpecificProjectTasks: vi.fn(async () => []),
}));

const reads = vi.hoisted(() => ({
    config: vi.fn(async () => undefined),
    sprints: vi.fn(async () => undefined),
    milestones: vi.fn(async () => ({ milestones: [] })),
}));
vi.mock("../../features/tasks/sprint-milestone/services", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../../features/tasks/sprint-milestone/services")>()),
    loadSprintConfig: reads.config,
    loadProjectSprints: reads.sprints,
    loadProjectMilestones: reads.milestones,
    loadMilestoneFavorites: vi.fn(async () => []),
}));

const mount = (path: string) => {
    const wrapper = ({ children }: { children: ReactNode }) =>
        createElement(MemoryRouter, { initialEntries: [path] }, children);
    return renderHook(
        () => ({
            navigate: useNavigate(),
            state: useProjectTaskManagement({
                myself: { userId: "u1", teamId: "t1", userName: "Me", userEmail: "m@x.io" },
                accessToken: "token",
                currentTeamId: "",
            }),
        }),
        { wrapper }
    );
};

type View = ReturnType<typeof mount>;

const settle = () =>
    act(async () => {
        for (let i = 0; i < 5; i++) await Promise.resolve();
    });

const openProject = async (view: View, projectId: number) => {
    act(() =>
        view.result.current.state.usePM.setCurrentProject({
            projectId,
            projectName: "P",
            projectTags: [],
        } as never)
    );
    await settle();
};

const go = async (view: View, path: string) => {
    act(() => view.result.current.navigate(path));
    await settle();
};

const counts = () => [
    reads.config.mock.calls.length,
    reads.sprints.mock.calls.length,
    reads.milestones.mock.calls.length,
];

beforeEach(() => {
    localStorage.clear();
    Object.values(reads).forEach((read) => read.mockClear());
});
afterEach(() => localStorage.clear());

describe("project extras on demand", () => {
    it.each(["/workspace/inbox", "/workspace/chat", "/workspace/genos", "/workspace/notes"])(
        "%s reads none of the three, remembered project or not",
        async (path) => {
            localStorage.setItem("lastProjectId", "10");
            const view = mount(path);
            await settle();
            await openProject(view, 10);

            expect(counts()).toEqual([0, 0, 0]);
        }
    );

    it("a task page reads each once", async () => {
        const view = mount("/workspace/tasks/project/10");
        await openProject(view, 10);

        expect(counts()).toEqual([1, 1, 1]);
    });

    it("a task page still asks for the remembered project before the list answers", async () => {
        localStorage.setItem("lastProjectId", "10");
        const view = mount("/workspace/tasks");
        await settle();
        expect(counts()).toEqual([1, 1, 1]);

        await openProject(view, 10);
        expect(counts()).toEqual([1, 1, 1]);
    });

    it("a screen that shows them off the task pages asks once", async () => {
        const view = mount("/workspace/chat");
        await openProject(view, 10);

        const preview = renderHook(() => useDemandProjectExtras(view.result.current.state.useSM));
        view.rerender();
        await settle();
        preview.rerender();
        await settle();

        expect(counts()).toEqual([1, 1, 1]);
    });

    it("going to another page and back does not read them again", async () => {
        const view = mount("/workspace/tasks/project/10");
        await openProject(view, 10);

        await go(view, "/workspace/chat");
        await go(view, "/workspace/tasks/project/10");

        expect(counts()).toEqual([1, 1, 1]);
    });

    it("once wanted, a project switch loads them on any page, as before", async () => {
        const view = mount("/workspace/tasks/project/10");
        await openProject(view, 10);

        await go(view, "/workspace/chat");
        await openProject(view, 11);

        expect(counts()).toEqual([2, 2, 2]);
    });

    it("a bulk change reloads a milestone list something else loaded (the chat filter)", async () => {
        const view = mount("/workspace/chat");
        await openProject(view, 10);
        await act(async () => {
            await view.result.current.state.useSM.loadMilestonesForProject(10);
        });
        await act(async () => emitTasksBulkChanged(10));
        await settle();

        expect(counts()).toEqual([0, 0, 2]);
    });

    it("a bulk change reloads milestones only where they have been wanted", async () => {
        const view = mount("/workspace/genos");
        await openProject(view, 10);
        await act(async () => emitTasksBulkChanged(10));
        await settle();
        expect(counts()).toEqual([0, 0, 0]);

        await go(view, "/workspace/tasks/project/10");
        await act(async () => emitTasksBulkChanged(10));
        await settle();
        expect(counts()).toEqual([1, 1, 2]);
    });
});
