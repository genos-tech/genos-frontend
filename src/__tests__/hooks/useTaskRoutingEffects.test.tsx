// Lint (exhaustive-deps): the URL effects do not run again just because the
// project and task managers are new objects.

import type { ReactNode } from "react";
import { renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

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
