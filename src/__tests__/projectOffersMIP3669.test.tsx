/**
 * MIP-3669: Delete Project is offered to the project's owner only, and the new-task shortcut
 * starts no task in a project the person is not on.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TaskHeader } from "../features/tasks/components/header/TaskHeader";
import { useStartTaskFromShortcut } from "../features/tasks/hooks/useStartTaskFromShortcut";
import { enFull as en } from "../i18n/locales/en/full";
import { subscribeRequestErrors } from "../services/requestErrorNotifier";

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "t" }),
    useOptionalAccessToken: () => "t",
}));
vi.mock("../features/tasks/components/header/TaskSearchBar", () => ({
    TaskSearchBar: () => null,
}));
vi.mock("../features/tasks/diagram/components/LazyTaskDiagram", () => ({
    LazyTaskDiagram: () => null,
}));

afterEach(cleanup);

const project = { projectId: 7, projectName: "P", isJoined: true, projectTags: [] };

const openMenu = (ownerUserId: string | null) => {
    render(
        <MemoryRouter initialEntries={["/workspace/tasks/project/7"]}>
            <CssVarsProvider>
                <TaskHeader
                    myself={{ userId: "u1", teamId: "t1" } as never}
                    setMyself={vi.fn()}
                    socket={null}
                    useCM={{ allChats: [] } as never}
                    usePM={{ teamProjects: [project], currentProject: project } as never}
                    useSM={{} as never}
                    useTEM={{ teamMembers: [] } as never}
                    useUISM={{} as never}
                    useTM={
                        {
                            taskFieldRules: ownerUserId ? { projectId: 7, ownerUserId } : null,
                            isCreatingTask: { flag: false },
                        } as never
                    }
                    onCloseTaskHome={vi.fn()}
                    onCreateProject={vi.fn()}
                    onDeleteProject={vi.fn()}
                    onManageTags={vi.fn()}
                />
            </CssVarsProvider>
        </MemoryRouter>
    );
    fireEvent.click(screen.getByLabelText("More options"));
    return () => screen.queryByRole("menuitem", { name: en.tasks.header.deleteProjectMenuItem });
};

describe("Delete Project in the table header's menu", () => {
    it("is offered to the owner", () => {
        expect(openMenu("u1")()).toBeTruthy();
    });

    it.each([
        ["a person who is not the owner", "u2"],
        ["anyone while the owner is not known yet", null],
    ])("is not offered to %s", (_, owner) => {
        expect(openMenu(owner)()).toBeNull();
    });
});

describe("the new-task shortcut", () => {
    const press = (isJoined: boolean) => {
        const start = vi.fn();
        const refused = vi.fn();
        const unsubscribe = subscribeRequestErrors(refused);
        const { result } = renderHook(() =>
            useStartTaskFromShortcut(7, [{ ...project, isJoined }], start)
        );
        result.current();
        unsubscribe();
        return { start, refused };
    };

    it("starts a task in a project the person is on", () => {
        const { start, refused } = press(true);
        expect(start).toHaveBeenCalledTimes(1);
        expect(refused).not.toHaveBeenCalled();
    });

    it("starts none in a project the person is not on, and says so", () => {
        const { start, refused } = press(false);
        expect(start).not.toHaveBeenCalled();
        expect(refused.mock.calls[0][0]).toBe("permissionDenied");
    });
});
