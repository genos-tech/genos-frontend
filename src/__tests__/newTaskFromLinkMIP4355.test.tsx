/** MIP-4355: `?new=task` opens the new-task form once, in the linked project and no other. */
import { renderHook } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { useNewTaskFromLink } from "../features/tasks/hooks/useNewTaskFromLink";

const run = (address: string, isActiveRoute = true) => {
    const openNewTask = vi.fn();
    const hook = renderHook(
        ({ project }: { project: number | undefined }) => {
            const { pathname, search } = useLocation();
            useNewTaskFromLink({
                isActiveRoute,
                pathname,
                currentProjectId: project,
                openNewTask,
            });
            return search;
        },
        {
            initialProps: { project: undefined as number | undefined },
            wrapper: ({ children }) => (
                <MemoryRouter initialEntries={[address]}>{children}</MemoryRouter>
            ),
        }
    );
    return { openNewTask, ...hook };
};

describe("a link that asks for a new task", () => {
    it("waits for the linked project, opens the form once and takes the ask off the address", () => {
        const { openNewTask, rerender, result } = run("/workspace/tasks/project/9?new=task");
        rerender({ project: 4 });
        expect(openNewTask).not.toHaveBeenCalled();

        rerender({ project: 9 });
        expect(openNewTask).toHaveBeenCalledTimes(1);
        expect(result.current).toBe("");

        rerender({ project: 4 });
        rerender({ project: 9 });
        expect(openNewTask).toHaveBeenCalledTimes(1);
    });

    it("does nothing without the ask, or while Tasks is not the page shown", () => {
        const plain = run("/workspace/tasks/project/9");
        plain.rerender({ project: 9 });
        expect(plain.openNewTask).not.toHaveBeenCalled();

        const hidden = run("/workspace/tasks/project/9?new=task", false);
        hidden.rerender({ project: 9 });
        expect(hidden.openNewTask).not.toHaveBeenCalled();
    });
});
