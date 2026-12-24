/**
 * MIP-3702: the project an address names stays open. Outside a project its rows answer "not found",
 * and a late answer about the remembered project never moves a person off the one opened since.
 *
 * The real `useProjectManagement` and `useTaskRouting` together, under the browser's own router:
 * the address bar is what these tests read.
 */
import { act, cleanup, renderHook } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { tasksChannel } from "../db/workers/channels";
import { useTaskRouting } from "../features/tasks/hooks/useTaskRouting";
import { resetBootProjectTasks } from "../features/tasks/services/loadProjectTasks";
import { loadTeamProjects } from "../features/tasks/services/loadTeamProjects";
import { useProjectManagement } from "../hooks/common/useProjectManagement";
import type { TaskManagementState } from "../hooks/tasks/useTaskManagement";
import { syncStatus } from "../services/syncStatus";
import type { UserProps } from "../types/admin";

vi.mock("../db/workers/channels", () => ({ tasksChannel: { request: vi.fn() } }));
vi.mock("../features/tasks/services/loadTeamProjects", () => ({
    loadTeamProjects: vi.fn(),
}));

const request = tasksChannel.request as ReturnType<typeof vi.fn>;
const listMock = loadTeamProjects as unknown as ReturnType<typeof vi.fn>;
// No userId: the hook's own boot effect stays out of the way; the tests call the loader.
const myself = { teamId: "team-1", userId: "" } as UserProps;

const listed = (projectId: number, isJoined = true) => ({
    projectId,
    projectName: `P${projectId}`,
    projectTags: [],
    projectLabels: [],
    isPrivate: false,
    systemUserId: "sys",
    isJoined,
});
const useTM = {
    isTaskPreviewVisible: false,
    currentPreviewTask: null,
    currentPreviewTaskId: -1,
    currentPreviewKind: "task",
    currentPreviewMilestoneId: -1,
    setCurrentPreviewMilestoneId: () => {},
    setIsTaskPreviewVisible: () => {},
} as never as TaskManagementState;

// The answer about a project's rows arrives well after the address has been acted on.
const LATE_MS = 300;
const notFound = () => new Error("Failed to load project tasks (HTTP 404)");
const answerNotFoundFor = (...projectIds: number[]) =>
    request.mockImplementation(async (_, payload: { projectId: number }) => {
        if (!projectIds.includes(payload.projectId)) return "done";
        await new Promise((resolve) => setTimeout(resolve, LATE_MS));
        throw notFound();
    });

beforeEach(() => {
    vi.useFakeTimers();
    resetBootProjectTasks();
    request.mockReset();
    listMock.mockReset();
    listMock.mockResolvedValue([listed(5), listed(6), listed(2, false)]);
    syncStatus.__reset();
    localStorage.clear();
    vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    window.history.replaceState({}, "", "/");
});

/** A page load at `address`, with `remembered` as the project the person had open before. */
const load = async (address: string, remembered: number) => {
    window.history.replaceState({}, "", address);
    localStorage.setItem("lastProjectId", String(remembered));
    const view = renderHook(
        () => {
            const usePM = useProjectManagement(myself, "tok", "team-1");
            useTaskRouting({ usePM, useTM, isActiveRoute: true });
            return usePM;
        },
        { wrapper: BrowserRouter }
    );
    // One `act` per step: React runs its effects at the end of each, as a browser does between
    // the list's answer and the rows' answer.
    let loading: Promise<void> = Promise.resolve();
    await act(async () => {
        loading = view.result.current.loadProjectsAndTasks(remembered);
        await vi.advanceTimersByTimeAsync(0);
    });
    for (const ms of [LATE_MS / 2, LATE_MS, LATE_MS * 2]) {
        await act(async () => {
            await vi.advanceTimersByTimeAsync(ms);
        });
    }
    await act(() => loading);
    return view;
};

describe("a page load at the address of a project the person is not on", () => {
    it("keeps that project and that address", async () => {
        answerNotFoundFor(2);
        const view = await load("/workspace/tasks/project/2?view=project", 2);
        expect(view.result.current.currentProject?.projectId).toBe(2);
        expect(window.location.pathname).toBe("/workspace/tasks/project/2");
        expect(window.location.search).toBe("?view=project");
    });

    it("keeps a task's address too", async () => {
        answerNotFoundFor(2);
        const view = await load("/workspace/tasks/project/2/milestone/9", 2);
        expect(view.result.current.currentProject?.projectId).toBe(2);
        expect(window.location.pathname).toBe("/workspace/tasks/project/2/milestone/9");
    });
});

describe("a late answer about the remembered project", () => {
    it("leaves the project the address names open", async () => {
        answerNotFoundFor(2);
        const view = await load("/workspace/tasks/project/6", 2);
        expect(view.result.current.currentProject?.projectId).toBe(6);
        expect(window.location.pathname).toBe("/workspace/tasks/project/6");
        expect(localStorage.getItem("lastProjectId")).not.toBe("2");
    });

    it("still moves to a joined project when the address names no project", async () => {
        answerNotFoundFor(2);
        const view = await load("/workspace/tasks", 2);
        expect(view.result.current.currentProject?.projectId).toBe(5);
        expect(window.location.pathname).toBe("/workspace/tasks/project/5");
    });
});
