import { createElement, type ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    loadProjectTasksAtBoot,
    resetBootProjectTasks,
} from "../features/tasks/services/loadProjectTasks";
import { resetProjectScopes } from "../features/tasks/state/projectStatusScopeStore";
import { useProjectManagement } from "../hooks/common/useProjectManagement";
import { useProjectTaskManagement } from "../hooks/common/useProjectTaskManagement";
import type { UserProps } from "../types/admin";

// MIP-2723 (part 2): on a page load the remembered project's rows, config, sprints and milestones were
// asked for only AFTER the project list came back, although they need nothing from it but a project id
// the page already remembers. They now go out with the list. What must not change: nothing is asked
// twice, nothing is asked on a team switch or without a token, and a project the list does not open
// gets its own load.

const h = vi.hoisted(() => ({
    request: vi.fn(),
    loadTeamProjects: vi.fn(),
    sm: {
        loadConfigForProject: vi.fn(async () => undefined),
        loadSprintsForProject: vi.fn(async () => undefined),
        loadMilestonesForProject: vi.fn(async () => undefined),
    },
}));
vi.mock("../db/workers/channels", () => ({
    tasksChannel: { request: (...a: unknown[]) => h.request(...a) },
}));
vi.mock("../features/tasks/services/loadTeamProjects", () => ({
    loadTeamProjects: h.loadTeamProjects,
}));
vi.mock("../features/tasks/services/popSpecificProjectTasks", () => ({
    popSpecificProjectTasks: vi.fn(async () => []),
}));
vi.mock("../services/api", () => ({ authApi: vi.fn(() => null) }));
vi.mock("../hooks/tasks/useSprintMilestoneManagement", () => {
    const stub = {
        ...h.sm,
        refreshSprintsForProject: vi.fn(async () => true),
        refreshMilestone: vi.fn(async () => undefined),
        initializeSprintMilestoneStates: vi.fn(),
        demandProjectExtras: vi.fn(),
    };
    return { useSprintMilestoneManagement: () => stub };
});

const me = (over: Partial<UserProps> = {}) =>
    ({ userId: "u1", teamId: "t1", teamName: "T", ...over }) as UserProps;
const project = (projectId: number) =>
    ({
        projectId,
        projectName: `P${projectId}`,
        projectTags: [],
        projectLabels: [],
        isPrivate: false,
        isJoined: true,
        archived: false,
    }) as never;

/** `loadTeamProjects` that answers when told to. */
const deferredList = () => {
    let resolve!: (rows: unknown[]) => void;
    h.loadTeamProjects.mockImplementation(
        () => new Promise((r) => (resolve = r as (rows: unknown[]) => void))
    );
    return (rows: unknown[]) => resolve(rows);
};

/** Runs the timers and the microtasks they leave, inside act: the pick sets state from async code. */
const settle = () =>
    act(async () => {
        await vi.advanceTimersByTimeAsync(0);
        for (let i = 0; i < 10; i++) await Promise.resolve();
    });

const taskLoads = () =>
    h.request.mock.calls.filter((c) => c[0] === "loadProjectTasks").map((c) => c[1].projectId);

beforeEach(() => {
    vi.useFakeTimers();
    resetBootProjectTasks();
    h.request.mockReset();
    h.request.mockResolvedValue({ statuses: null, statusCounts: null });
    h.loadTeamProjects.mockReset();
    for (const fn of Object.values(h.sm)) fn.mockClear();
    localStorage.clear();
    resetProjectScopes();
});
afterEach(() => vi.useRealTimers());

describe("loadProjectTasksAtBoot", () => {
    it("lets a second boot caller join the load instead of repeating it, finished or not", async () => {
        await loadProjectTasksAtBoot(me(), 11, "tok");
        await loadProjectTasksAtBoot(me(), 11, "tok");
        expect(taskLoads()).toEqual([11]);
    });

    it("is one load per team and project", async () => {
        await loadProjectTasksAtBoot(me(), 12, "tok");
        await loadProjectTasksAtBoot(me(), 13, "tok");
        await loadProjectTasksAtBoot(me({ teamId: "t2" }), 12, "tok");
        expect(taskLoads()).toEqual([12, 13, 12]);
    });

    it("asks again once the load is older than the join window (a click minutes later is fresh)", async () => {
        await loadProjectTasksAtBoot(me(), 14, "tok");
        await vi.advanceTimersByTimeAsync(8_001);
        await loadProjectTasksAtBoot(me(), 14, "tok");
        expect(taskLoads()).toEqual([14, 14]);
    });

    it("forgets a load that failed, so the next boot caller tries again", async () => {
        h.request.mockRejectedValueOnce(new Error("boom"));
        await expect(loadProjectTasksAtBoot(me(), 15, "tok")).rejects.toThrow("boom");
        await loadProjectTasksAtBoot(me(), 15, "tok");
        expect(taskLoads()).toEqual([15, 15]);
    });

    it("asks nothing without a token, and does not remember that nothing was asked", async () => {
        await loadProjectTasksAtBoot(me(), 16, null);
        expect(taskLoads()).toEqual([]);
        await loadProjectTasksAtBoot(me(), 16, "tok");
        expect(taskLoads()).toEqual([16]);
    });
});

describe("useProjectManagement: the remembered project's rows go out with the project list", () => {
    it("starts them before the list answers, and the list's pick joins that load", async () => {
        localStorage.setItem("lastProjectId", "5");
        const answer = deferredList();
        renderHook(() => useProjectManagement(me(), "tok", ""));
        await vi.advanceTimersByTimeAsync(0);
        expect(h.loadTeamProjects).toHaveBeenCalledTimes(1);
        expect(taskLoads()).toEqual([5]); // before the list has answered

        answer([project(5), project(6)]);
        await vi.advanceTimersByTimeAsync(0);
        expect(taskLoads()).toEqual([5]); // the pick did not ask again
    });

    it("loads the project the list picks when it is not the remembered one", async () => {
        localStorage.setItem("lastProjectId", "5");
        const answer = deferredList();
        renderHook(() => useProjectManagement(me(), "tok", ""));
        await vi.advanceTimersByTimeAsync(0);
        answer([project(6)]); // 5 is gone from the list
        await vi.advanceTimersByTimeAsync(0);
        expect(taskLoads()).toEqual([5, 6]);
    });

    it.each([
        ["nothing is remembered", () => undefined, "tok", ""],
        ["there is no token", () => localStorage.setItem("lastProjectId", "5"), null, ""],
        [
            "the remembered id is not a project id",
            () => localStorage.setItem("lastProjectId", "abc"),
            "tok",
            "",
        ],
    ])("starts nothing early when %s", async (_why, setup, token, team) => {
        setup();
        deferredList();
        renderHook(() => useProjectManagement(me(), token as string | null, team));
        await vi.advanceTimersByTimeAsync(0);
        expect(taskLoads()).toEqual([]);
    });

    it("starts nothing early while a team switch is still settling", async () => {
        localStorage.setItem("lastProjectId", "5");
        deferredList();
        renderHook(() => useProjectManagement(me({ teamId: "t2" }), "tok", "t1"));
        await vi.advanceTimersByTimeAsync(0);
        expect(taskLoads()).toEqual([]);
    });
});

describe("useProjectTaskManagement: config, sprints and milestones go out with the project list", () => {
    const wrapper = ({ children }: { children: ReactNode }) =>
        // A task page: elsewhere the three wait until something shows them (MIP-2999).
        createElement(MemoryRouter, { initialEntries: ["/workspace/tasks"] }, children);
    const mount = (props: { myself?: UserProps; token?: string; team?: string } = {}) =>
        renderHook(
            () =>
                useProjectTaskManagement({
                    myself: (props.myself ?? me()) as never,
                    accessToken: props.token ?? "tok",
                    currentTeamId: props.team ?? "",
                }),
            { wrapper }
        );
    const asked = () => h.sm.loadConfigForProject.mock.calls.map((c) => (c as unknown[])[0]);

    it("asks for the remembered project at once, and not a second time when the list opens it", async () => {
        localStorage.setItem("lastProjectId", "7");
        const answer = deferredList();
        mount();
        await settle();
        expect(asked()).toEqual([7]);
        expect(h.sm.loadSprintsForProject).toHaveBeenCalledWith(7);
        expect(h.sm.loadMilestonesForProject).toHaveBeenCalledTimes(1);

        answer([project(7)]);
        await settle();
        expect(asked()).toEqual([7]);
    });

    it("still loads the project the list opens when it is another one", async () => {
        localStorage.setItem("lastProjectId", "7");
        const answer = deferredList();
        mount();
        await settle();
        answer([project(8)]);
        await settle();
        expect(asked()).toEqual([7, 8]);
    });

    it("loads a project again on a later change to it (the early load is skipped once, not for ever)", async () => {
        localStorage.setItem("lastProjectId", "7");
        const answer = deferredList();
        const view = mount();
        await settle();
        answer([project(7), project(9)]);
        await settle();
        act(() => view.result.current.usePM.setCurrentProject(project(9)));
        await settle();
        act(() => view.result.current.usePM.setCurrentProject(project(7)));
        await settle();
        expect(asked()).toEqual([7, 9, 7]);
    });

    it.each([
        ["nothing is remembered", () => undefined, "tok", ""],
        ["there is no token", () => localStorage.setItem("lastProjectId", "7"), "", ""],
        [
            "a team switch is settling",
            () => localStorage.setItem("lastProjectId", "7"),
            "tok",
            "t0",
        ],
    ])("asks for nothing early when %s", async (_why, setup, token, team) => {
        setup();
        deferredList();
        mount({ token, team });
        await settle();
        expect(asked()).toEqual([]);
    });
});
