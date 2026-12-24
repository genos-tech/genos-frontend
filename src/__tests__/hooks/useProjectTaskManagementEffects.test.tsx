// Lint (exhaustive-deps): the effects do not run again just because the three
// managers are new objects, and a trigger uses the managers of that render.

import type { ReactNode } from "react";
import { renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { emitTaskCardPushed } from "../../features/tasks/services/taskEvents";
import { useProjectTaskManagement } from "../../hooks/common/useProjectTaskManagement";

const calls: string[] = [];
let render = 0;
const project = { projectId: 7 };
const state: Record<string, unknown> = {
    projectMilestones: {},
    currentProject: project,
    teamProjects: [],
    allTasks: [],
    currentPreviewTaskId: 5,
    currentPreviewMilestoneId: -1,
    isNewTaskCreated: false,
    isNewProjectCreated: false,
    isTaskPreviewVisible: true,
};

// A new object with new functions on every call; the values are the shared state.
const manager = () => {
    const made = new Map<string, unknown>();
    const tag = render;
    return new Proxy(
        {},
        {
            get: (_, name: string) => {
                if (name in state) return state[name];
                if (name === "tsTasksLoadedToIDB") return undefined;
                if (name === "loadSprintsForProject") return stableLoad;
                if (!made.has(name))
                    made.set(name, () => {
                        calls.push(`${name}@${tag}`);
                        return Promise.resolve();
                    });
                return made.get(name);
            },
        }
    );
};
const stableLoad = vi.fn(async () => {});

vi.mock("../../hooks/common/useProjectManagement", () => ({
    useProjectManagement: () => manager(),
}));
vi.mock("../../hooks/tasks/useTaskManagement", () => ({ useTaskManagement: () => manager() }));
vi.mock("../../hooks/tasks/useSprintMilestoneManagement", () => ({
    useSprintMilestoneManagement: () => manager(),
}));

const count = (name: string) => calls.filter((c) => c.startsWith(`${name}@`)).length;

describe("useProjectTaskManagement effects", () => {
    it("run on their own triggers only, with that render's managers", () => {
        const hook = renderHook(
            (props: { currentTeamId: string }) => {
                render += 1;
                return useProjectTaskManagement({
                    myself: { userId: "u1", teamId: props.currentTeamId },
                    accessToken: "tok",
                    ...props,
                });
            },
            {
                initialProps: { currentTeamId: "t1" },
                wrapper: ({ children }: { children: ReactNode }) => (
                    <MemoryRouter initialEntries={["/workspace/tasks"]}>{children}</MemoryRouter>
                ),
            }
        );
        const first = [...calls];
        expect(count("loadSelectedTask")).toBe(1);
        expect(count("setTeamProjects")).toBe(1);

        hook.rerender({ currentTeamId: "t1" });
        hook.rerender({ currentTeamId: "t1" });
        expect(calls).toEqual(first);

        state.currentPreviewTaskId = 6;
        hook.rerender({ currentTeamId: "t1" });
        expect(calls).toContain(`loadSelectedTask@${render}`);
        expect(count("loadSelectedTask")).toBe(2);

        hook.rerender({ currentTeamId: "t2" });
        expect(calls).toContain(`setTeamProjects@${render}`);
        expect(count("setTeamProjects")).toBe(2);
    });

    it("reads the open project's tasks again when a task card arrives (MIP-3231)", async () => {
        vi.useFakeTimers();
        const hook = renderHook(
            () =>
                useProjectTaskManagement({
                    myself: { userId: "u1", teamId: "t1" },
                    accessToken: "tok",
                    currentTeamId: "t1",
                }),
            {
                wrapper: ({ children }: { children: ReactNode }) => (
                    <MemoryRouter initialEntries={["/workspace/tasks"]}>{children}</MemoryRouter>
                ),
            }
        );
        const before = count("refreshProjectTasks");
        emitTaskCardPushed("a-chat-not-loaded-yet");
        await vi.advanceTimersByTimeAsync(1000);
        expect(count("refreshProjectTasks")).toBe(before + 1);
        hook.unmount();
        vi.useRealTimers();
    });
});
