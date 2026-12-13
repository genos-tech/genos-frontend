/** MIP-3233, on a phone: a picked task of another project goes to that project's address. */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MobileTaskHome } from "../features/tasks/MobileTaskHome";

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "t" }) }));
vi.mock("../features/tasks/components/header/TaskSearchBar", () => ({
    TaskSearchBar: ({ openTask }: { openTask: (taskId: number, projectId: number) => void }) => (
        <button onClick={() => openTask(19, 2)}>pick</button>
    ),
}));
vi.mock("../features/tasks/components/sidebar/TaskSidebarMain", () => ({
    TaskSidebar: () => null,
}));

afterEach(cleanup);

const Path = () => <output data-testid="path">{useLocation().pathname}</output>;

describe("MobileTaskHome task search", () => {
    it("opens another project's task at its own address", () => {
        const setCurrentPreviewTaskId = vi.fn();
        render(
            <MemoryRouter initialEntries={["/workspace/tasks"]}>
                <CssVarsProvider>
                    <Path />
                    <MobileTaskHome
                        {...({
                            myself: { userId: "u1", teamId: "t1" },
                            usePM: { currentProject: null, teamProjects: [] },
                            useTM: {
                                isCreatingTask: { flag: false },
                                currentPreviewTaskId: -1,
                                setCurrentPreviewTaskId,
                                setIsTaskPreviewVisible: vi.fn(),
                            },
                            useNM: { tabItems: [], selectedTabIndex: 0 },
                            useCM: { allChats: [] },
                            useTEM: { teamMembers: [] },
                            useSM: {},
                            useUISM: {},
                            socket: null,
                            isActiveRoute: true,
                            setMyself: vi.fn(),
                            onCloseTaskHome: vi.fn(),
                            setOpenJoinProject: vi.fn(),
                        } as unknown as React.ComponentProps<typeof MobileTaskHome>)}
                    />
                </CssVarsProvider>
            </MemoryRouter>
        );
        fireEvent.click(screen.getByRole("button", { name: "pick" }));
        expect(screen.getByTestId("path").textContent).toBe("/workspace/tasks/project/2/task/19");
        expect(setCurrentPreviewTaskId).not.toHaveBeenCalled();
    });
});
