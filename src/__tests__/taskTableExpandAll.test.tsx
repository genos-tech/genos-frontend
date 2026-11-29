/**
 * Expand all / Collapse all in the task table's filter bar (MIP-2705).
 *
 * The buttons show only while a single milestone is filtered (the sidebar's milestone
 * scope, or exactly one picked in the Milestone filter). The table and the filter bar are
 * real; the rows are a stub that lists what the table would draw.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DraggableTaskTable } from "../features/tasks/components/table/DraggableTaskTable";
import { UserProps } from "../types/admin";
import { TaskTableProps } from "../types/tasks";

vi.mock("@hello-pangea/dnd", () => ({
    DragDropContext: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    Droppable: ({ children }: { children: (p: unknown, s: unknown) => React.ReactNode }) => (
        <>{children({ droppableProps: {}, innerRef: () => {}, placeholder: null }, {})}</>
    ),
    Draggable: ({ children }: { children: (p: unknown, s: unknown) => React.ReactNode }) => (
        <>{children({}, {})}</>
    ),
}));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../features/tasks/services/projectSavedFilters", () => ({
    loadProjectSavedFilters: vi.fn().mockResolvedValue([]),
    createProjectSavedFilter: vi.fn(),
    updateProjectSavedFilter: vi.fn(),
    deleteProjectSavedFilter: vi.fn(),
}));
vi.mock("../features/tasks/components/table/TaskTableRows", () => ({
    TaskTableRows: ({ displayRows }: { displayRows: TaskTableProps[] }) => (
        <div data-testid="rows">{displayRows.map((r) => r.id).join(",")}</div>
    ),
}));
vi.mock("../features/tasks/components/table/TaskTableColumnSettings", () => ({
    TaskTableColumnSettings: () => null,
}));
vi.mock("../hooks/tasks/useProjectCustomFields", () => ({
    useProjectCustomFields: () => ({ fields: [] }),
}));
vi.mock("../features/admin/services/popTeamMembers", () => ({
    popTeamMembers: vi.fn().mockResolvedValue([]),
}));

const makeRow = (id: string, extra: Partial<TaskTableProps> = {}): TaskTableProps =>
    ({
        id,
        displayId: `KDS-${id}`,
        title: `Task ${id}`,
        status: "Open",
        priority: "Medium",
        effortLevel: "Medium",
        dueDate: "",
        projectId: 1,
        parentTaskId: null,
        rootTaskId: Number(id),
        milestoneId: null,
        sprintId: null,
        isMilestone: false,
        assigneeId: "u1",
        tags: [],
        ...extra,
    }) as unknown as TaskTableProps;

// Milestone 1 (row 10) > 11 > 12 > 13; milestone 2 (row 20) > 21; a plain tree 30 > 31.
const ROWS = [
    makeRow("10", { isMilestone: true, milestoneId: 1, title: "Alpha" }),
    makeRow("11", { parentTaskId: "10", milestoneId: 1 }),
    makeRow("12", { parentTaskId: "11", milestoneId: 1 }),
    makeRow("13", { parentTaskId: "12", milestoneId: 1 }),
    makeRow("20", { isMilestone: true, milestoneId: 2, title: "Beta" }),
    makeRow("21", { parentTaskId: "20", milestoneId: 2 }),
    makeRow("30"),
    makeRow("31", { parentTaskId: "30" }),
];

const milestone = (milestoneId: number, title: string) => ({
    milestoneId,
    title,
    status: "Open",
    sprintId: null,
    isDeleted: false,
    projectId: 1,
});

const mount = (scope: number | null = null) => {
    const useTM = {
        allTasks: ROWS,
        setAllTasks: vi.fn(),
        tableMilestoneFilterId: scope,
        setTableMilestoneFilter: vi.fn(),
        tagsRevision: 0,
        currentPreviewTaskId: -1,
        currentPreviewMilestoneId: -1,
        currentPreviewKind: "task",
        currentPreviewTask: null,
        setCurrentPreviewTask: vi.fn(),
        syncPreviewEdit: vi.fn(),
        isLoadingTasks: false,
        ensureProjectStatuses: vi.fn(),
    };
    const useSM = {
        projectSprints: { 1: [] },
        projectMilestones: { 1: [milestone(1, "Alpha"), milestone(2, "Beta")] },
        isMilestoneFavorited: () => false,
    };
    render(
        <CssVarsProvider>
            <DraggableTaskTable
                myself={{ teamId: "t1", userId: "u1" } as unknown as UserProps}
                setMyself={vi.fn()}
                setTeamMembers={vi.fn()}
                socket={null}
                teamMembers={[]}
                useCM={{} as never}
                usePM={{ currentProject: { projectId: 1, projectTags: [] } } as never}
                useSM={useSM as never}
                useTEM={{} as never}
                useTM={useTM as never}
                useUISM={{} as never}
            />
        </CssVarsProvider>
    );
};

const shown = () => screen.getByTestId("rows").textContent!.split(",").sort().join(",");
const button = (name: string) => screen.queryByRole("button", { name }) as HTMLButtonElement;
const pick = async (name: RegExp) => {
    if (!screen.queryByRole("menu")) {
        fireEvent.click(
            screen.getAllByRole("button").find((b) => /^Milestone/.test(b.textContent ?? ""))!
        );
    }
    fireEvent.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name }));
};

beforeEach(() => localStorage.clear());

describe("task table: Expand all / Collapse all", () => {
    it("is hidden with no milestone filtered", async () => {
        mount();
        await waitFor(() => expect(screen.getByTestId("rows")).toBeTruthy());
        expect(button("Expand all")).toBeNull();
        expect(button("Collapse all")).toBeNull();
    });

    it("shows with one milestone picked in the filter, and hides with two", async () => {
        mount();
        await pick(/Alpha/);
        await waitFor(() => expect(button("Expand all")).not.toBeNull());
        expect(button("Collapse all")).not.toBeNull();
        await pick(/Beta/);
        await waitFor(() => expect(button("Expand all")).toBeNull());
        expect(button("Collapse all")).toBeNull();
    });

    it("sidebar scope: opens every level, closes again, and disables what does nothing", async () => {
        mount(1);
        // The picked milestone's own row is forced open.
        await waitFor(() => expect(shown()).toBe("10,11"));
        expect(button("Collapse all").disabled).toBe(true);
        expect(button("Expand all").disabled).toBe(false);

        fireEvent.click(button("Expand all"));
        expect(shown()).toBe("10,11,12,13");
        expect(button("Expand all").disabled).toBe(true);
        expect(button("Collapse all").disabled).toBe(false);

        fireEvent.click(button("Collapse all"));
        // Forced-open rows stay open.
        expect(shown()).toBe("10,11");
        expect(button("Collapse all").disabled).toBe(true);
    });

    it("sits before Saved filters and Reset, Expand all first", async () => {
        mount(1);
        await waitFor(() => expect(button("Expand all")).not.toBeNull());
        const order = [
            button("Expand all"),
            button("Collapse all"),
            screen.getByRole("button", { name: /^Save the current filter combination/ }),
            screen.getByRole("button", { name: "Reset all filters to default" }),
        ];
        order.slice(1).forEach((el, i) => {
            expect(
                order[i].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING
            ).toBeTruthy();
        });
    });
});
