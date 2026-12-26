// Lint (exhaustive-deps): the URL effects do not run again just because the
// project and task managers are new objects.

import type { ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useTaskRouting } from "../../features/tasks/hooks/useTaskRouting";

describe("useTaskRouting effects", () => {
    it("opens what the URL names once, however often the managers are rebuilt", () => {
        const openProject = vi.fn();
        const loadTask = vi.fn(() => new Promise<void>(() => {}));
        // Stable, as the real list is: one of the effects is meant to follow it.
        const teamProjects = [{ projectId: 1 }];
        const hook = renderHook(
            () =>
                useTaskRouting({
                    usePM: {
                        teamProjects,
                        currentProject: undefined,
                        openProject,
                    } as never,
                    useTM: {
                        isTaskPreviewVisible: false,
                        currentPreviewKind: "task",
                        currentPreviewTaskId: -1,
                        currentPreviewMilestoneId: -1,
                        currentPreviewTask: undefined,
                        setCurrentPreviewTaskId: vi.fn(),
                        setIsTaskPreviewVisible: vi.fn(),
                        loadTask,
                    } as never,
                    isActiveRoute: true,
                }),
            {
                wrapper: ({ children }: { children: ReactNode }) => (
                    <MemoryRouter initialEntries={["/workspace/tasks/project/1/task/5"]}>
                        {children}
                    </MemoryRouter>
                ),
            }
        );
        const first = { open: openProject.mock.calls.length, load: loadTask.mock.calls.length };
        expect(first.load).toBe(1);

        hook.rerender();
        hook.rerender();
        expect(loadTask).toHaveBeenCalledTimes(first.load);
        expect(openProject).toHaveBeenCalledTimes(first.open);
    });
});

// MIP-3928: what the hook set to happen a moment later goes with it.
describe("useTaskRouting after it unmounts", () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    const mountAt = (path: string, loadTask = vi.fn(() => Promise.resolve())) => {
        vi.useFakeTimers();
        const setIsTaskPreviewVisible = vi.fn();
        const hook = renderHook(
            () =>
                useTaskRouting({
                    usePM: {
                        teamProjects: [{ projectId: 1 }],
                        currentProject: undefined,
                        openProject: vi.fn(),
                    } as never,
                    useTM: {
                        isTaskPreviewVisible: false,
                        currentPreviewKind: "task",
                        currentPreviewTaskId: -1,
                        currentPreviewMilestoneId: -1,
                        currentPreviewTask: undefined,
                        setCurrentPreviewTaskId: vi.fn(),
                        setCurrentPreviewMilestoneId: vi.fn(),
                        setIsTaskPreviewVisible,
                        loadTask,
                    } as never,
                    isActiveRoute: true,
                }),
            {
                wrapper: ({ children }: { children: ReactNode }) => (
                    <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>
                ),
            }
        );
        return { hook, setIsTaskPreviewVisible };
    };

    it.each([
        ["a task", "/workspace/tasks/project/1/task/5"],
        ["a milestone", "/workspace/tasks/project/1/milestone/5"],
    ])("leaves no timer running for %s link", async (_name, path) => {
        const { hook, setIsTaskPreviewVisible } = mountAt(path);
        await act(async () => {}); // the task has loaded
        hook.unmount();
        expect(vi.getTimerCount()).toBe(0);
        expect(setIsTaskPreviewVisible).not.toHaveBeenCalled();
    });

    it("sets no timer for a task that finishes loading afterwards", async () => {
        let loaded: () => void = () => {};
        const { hook } = mountAt(
            "/workspace/tasks/project/1/task/5",
            vi.fn(() => new Promise<void>((resolve) => (loaded = resolve)))
        );
        hook.unmount();
        await act(async () => loaded());
        expect(vi.getTimerCount()).toBe(0);
    });

    it("still opens the preview a moment later while it is mounted", async () => {
        const { setIsTaskPreviewVisible } = mountAt("/workspace/tasks/project/1/task/5");
        await act(() => vi.advanceTimersByTimeAsync(100));
        expect(setIsTaskPreviewVisible).toHaveBeenCalledWith(true);
    });
});
