/**
 * MIP-3166: the phone task screen's "⋮" menu opens the project milestone graph, the same dialog
 * the desktop header's icon opens.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MobileTaskHome } from "../features/tasks/MobileTaskHome";
import { enFull as en } from "../i18n/locales/en/full";

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "t" }) }));
vi.mock("../features/tasks/MobileTaskList", () => ({ MobileTaskList: () => null }));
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
    <MemoryRouter initialEntries={[path]} key={path}>
        <CssVarsProvider>
            <MobileTaskHome
                myself={{ userId: "viewer", teamId: "t1" } as never}
                setMyself={vi.fn()}
                setOpenJoinProject={vi.fn()}
                socket={null}
                useCM={{} as never}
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
                isActiveRoute={isActiveRoute}
                onCloseTaskHome={vi.fn()}
            />
        </CssVarsProvider>
    </MemoryRouter>
);

const openMenu = () =>
    fireEvent.click(screen.getByRole("button", { name: en.common.ui.moreMenu.ariaLabel }));
const entry = () => screen.queryByRole("menuitem", { name: en.tasks.tooltips.openMilestoneGraph });

describe("phone project menu: Open milestone graph (MIP-3166)", () => {
    afterEach(cleanup);

    it("is first in the menu, for any member, and opens and closes the project's graph", () => {
        render(screenAt("/workspace/tasks/project/7", 7));
        expect(screen.queryByTestId("milestone-graph")).toBeNull();
        openMenu();
        expect(screen.getAllByRole("menuitem")[0]).toBe(entry());
        fireEvent.click(entry()!);
        expect(screen.getByTestId("milestone-graph").textContent).toBe("milestones 7 P7");
        fireEvent.click(screen.getByTestId("milestone-graph"));
        expect(screen.queryByTestId("milestone-graph")).toBeNull();
    });

    it("closes the graph when the screen moves to another project", () => {
        const view = render(screenAt("/workspace/tasks/project/7", 7));
        openMenu();
        fireEvent.click(entry()!);
        view.rerender(screenAt("/workspace/tasks/project/7", 8));
        expect(screen.queryByTestId("milestone-graph")).toBeNull();
    });

    it("hides the graph while another home is on screen", () => {
        const view = render(screenAt("/workspace/tasks/project/7", 7));
        openMenu();
        fireEvent.click(entry()!);
        view.rerender(screenAt("/workspace/tasks/project/7", 7, false));
        expect(screen.queryByTestId("milestone-graph")).toBeNull();
    });
});
