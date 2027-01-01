/**
 * MIP-4176: the phone app's "Tags, statuses and fields" shows only what the app has no screen of its
 * own for, not the project's list.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MobileTaskHome } from "../features/tasks/MobileTaskHome";
import { enterWebPart } from "../features/webPart/webPart";
import { enFull as en } from "../i18n/locales/en/full";

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "t" }) }));
vi.mock("../features/tasks/MobileTaskList", () => ({
    MobileTaskList: () => <div data-testid="task-list" />,
}));
vi.mock("../features/tasks/components/header/TaskSearchBar", () => ({
    TaskSearchBar: () => null,
}));
vi.mock("../features/tasks/components/sidebar/TaskSidebarMain", () => ({
    TaskSidebar: () => null,
}));
vi.mock("../features/tasks/diagram/components/LazyTaskDiagram", () => ({
    LazyTaskDiagram: (props: {
        open: boolean;
        graphKind: string;
        projectId: number;
        rootLabel: string;
        onClose: () => void;
    }) =>
        props.open ? (
            <button
                data-testid="milestone-graph"
                onClick={props.onClose}
            >{`${props.graphKind} ${props.projectId} ${props.rootLabel}`}</button>
        ) : null,
}));

const screenAt = (path: string, projectId: number, isActiveRoute = true) => (
    <MemoryRouter key={path} initialEntries={[path]}>
        <CssVarsProvider>
            <MobileTaskHome
                isActiveRoute={isActiveRoute}
                myself={{ userId: "viewer", teamId: "t1" } as never}
                setMyself={vi.fn()}
                setOpenJoinProject={vi.fn()}
                socket={null}
                useCM={{ allChats: [] } as never}
                useNM={{ tabItems: [], selectedTabIndex: 0 } as never}
                useSM={{} as never}
                useTEM={{} as never}
                useUISM={{} as never}
                usePM={
                    {
                        currentProject: { projectId, projectName: `P${projectId}` },
                        teamProjects: [],
                    } as never
                }
                useTM={
                    {
                        taskFieldRules: null,
                        isCreatingTask: { flag: false },
                        setIsCreatingTask: vi.fn(),
                    } as never
                }
                onCloseTaskHome={vi.fn()}
            />
        </CssVarsProvider>
    </MemoryRouter>
);

beforeEach(() => {
    window.ReactNativeWebView = { postMessage: vi.fn() };
    enterWebPart("setup", true);
});
afterEach(() => {
    cleanup();
    sessionStorage.clear();
    delete window.ReactNativeWebView;
    delete document.documentElement.dataset.webPart;
});

describe("the project setup view of the phone app (MIP-4176)", () => {
    it("has one row for each thing to set up, and no task list", () => {
        render(screenAt("/workspace/tasks/project/7", 7));
        expect(screen.queryByTestId("task-list")).toBeNull();
        expect(screen.getByRole("button", { name: en.tasks.mobile.manageTags })).toBeTruthy();
        expect(screen.getByRole("button", { name: en.tasks.importCsv.menuItem })).toBeTruthy();
        expect(screen.getByRole("button", { name: en.tasks.mobile.newProject })).toBeTruthy();
    });

    it("opens the milestone graph from its row", () => {
        render(screenAt("/workspace/tasks/project/7", 7));
        fireEvent.click(
            screen.getByRole("button", { name: en.tasks.tooltips.openMilestoneGraph })
        );
        expect(screen.getByTestId("milestone-graph").textContent).toBe("milestones 7 P7");
    });
});
