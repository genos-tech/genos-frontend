/**
 * MIP-3035: the task graph and the project's own statuses ("Ready" is a status whose category is
 * Open) and "Rejected".
 *
 *  - a card says what the project calls its status, and its status menu offers the project's
 *    statuses, picking one sends its id;
 *  - Rejected is in neither the total nor the done count (as the server's milestone counts and the
 *    board have it), and reads "Rejected", not "Closed";
 *  - the card's edit is sent, and mirrored into the caches, with the status id kept or dropped as
 *    the server does.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AvatarContextProvider } from "../components/ui/avatars/AvatarContext";
import { MilestoneNodeView } from "../features/tasks/diagram/components/MilestoneNodeCard";
import { useScheduleLabel } from "../features/tasks/diagram/components/nodeTone";
import {
    applyTaskEdit,
    computeDescendantCounts,
    computeOverview,
    taskPatchOf,
} from "../features/tasks/diagram/components/taskFlowCanvasHelpers";
import { TaskNodeView } from "../features/tasks/diagram/components/TaskNodeCard";
import type { TaskGraph, TaskNodeData } from "../features/tasks/diagram/types";
import { getScheduleStatus } from "../features/tasks/diagram/utils/scheduleStatus";
import type { UserProps } from "../types/admin";
import type { ProjectStatusDef, TaskTableProps } from "../types/tasks";

// The project's statuses: Open, Ready (Open's second row), WIP, a custom "In QA" (WIP), Closed.
const row = (
    statusId: number,
    name: string,
    category: string,
    over: Partial<ProjectStatusDef> = {}
): ProjectStatusDef => ({
    statusId,
    name,
    category,
    builtinKey: null,
    color: "",
    sortOrder: statusId,
    isDefault: false,
    isArchived: false,
    canTurnOff: true,
    canDelete: true,
    ...over,
});
const ROWS: ProjectStatusDef[] = [
    row(1, "Open", "Open", { builtinKey: "Open", isDefault: true }),
    row(2, "Ready", "Open", { builtinKey: "In Review" }),
    row(3, "WIP", "WIP", { builtinKey: "WIP", isDefault: true }),
    row(4, "In QA", "WIP"),
    row(5, "Closed", "Closed", { builtinKey: "Closed", isDefault: true }),
];

const projectStatuses = vi.hoisted(() => ({ rows: [] as unknown[] }));
vi.mock("../hooks/tasks/useProjectStatuses", () => ({
    useProjectStatuses: () => ({ statuses: projectStatuses.rows, loaded: true, failed: false }),
}));

const NOOP = () => {};
const withContext = (node: React.ReactNode) => (
    <AvatarContextProvider
        value={{
            myself: { userId: "me", userName: "Me" } as unknown as UserProps,
            setMyself: NOOP,
            teamMemberProfiles: {},
            setTeamMemberProfiles: NOOP,
            socket: null,
            useCM: {} as never,
            useUISM: {} as never,
        }}
    >
        <CssVarsProvider>{node}</CssVarsProvider>
    </AvatarContextProvider>
);

type DataOver = Omit<Partial<TaskNodeData>, "task"> & { task?: Partial<TaskTableProps> };
const data = (over: DataOver = {}): TaskNodeData => {
    const { task, ...rest } = over;
    return {
        task: {
            id: 7,
            displayId: "MIP-7",
            title: "Node title",
            status: "Open",
            projectId: 1,
            customStatusId: null,
            priority: null,
            assigneeId: null,
            assigneeName: "",
            startDate: null,
            dueDate: null,
            isMilestone: false,
            ...task,
        } as unknown as TaskTableProps,
        isRoot: false,
        isCurrentPreview: false,
        isMilestone: false,
        isExternal: false,
        closedDescendantCount: 0,
        totalDescendantCount: 0,
        openBlockerCount: 0,
        projectName: null,
        onChange: vi.fn(),
        onAddSubtask: vi.fn(),
        onDelete: vi.fn(),
        onOpenPreview: vi.fn(),
        ...rest,
    };
};

afterEach(() => {
    projectStatuses.rows = [];
});

describe("a card says what the project calls its status", () => {
    it("a Ready task reads Ready on the task card, the ghost and the milestone card", () => {
        projectStatuses.rows = ROWS;
        const ready = { status: "Open", customStatusId: 2 };
        const view = (node: React.ReactNode) => {
            const { container, unmount } = render(withContext(node));
            const text = container.textContent ?? "";
            unmount();
            return text;
        };
        expect(view(<TaskNodeView data={data({ task: ready })} />)).toContain("Ready");
        expect(view(<TaskNodeView data={data({ isExternal: true, task: ready })} />)).toContain(
            "Ready"
        );
        expect(
            view(
                <MilestoneNodeView
                    data={data({ isMilestone: true, task: { ...ready, isMilestone: true } })}
                />
            )
        ).toContain("Ready");
    });

    it("a task with no status id reads as the project's default of its category", () => {
        projectStatuses.rows = ROWS;
        const { container } = render(
            withContext(<TaskNodeView data={data({ task: { status: "Open" } })} />)
        );
        expect(container.textContent).toContain("Open");
        expect(container.textContent).not.toContain("Ready");
    });
});

describe("the status menu offers the project's statuses (MIP-3035)", () => {
    const open = (over: DataOver) => {
        projectStatuses.rows = ROWS;
        const d = data(over);
        render(withContext(<TaskNodeView data={d} />));
        fireEvent.click(screen.getByRole("button", { name: /^(Open|Ready|WIP|In QA)$/ }));
        return d;
    };
    const item = (name: string) =>
        screen.getAllByRole("menuitem").find((el) => within(el).queryByText(name)) as HTMLElement;

    it("lists the project's rows, then Deleted, and not the system six on top of them", () => {
        open({ task: { status: "Open" } });
        const names = screen.getAllByRole("menuitem").map((el) => el.textContent);
        expect(names).toEqual(["Open", "Ready", "WIP", "In QA", "Closed", "Deleted"]);
    });

    it("picking Ready sends Open and the row's id", () => {
        const d = open({ task: { status: "Open" } });
        fireEvent.click(item("Ready"));
        expect(d.onChange).toHaveBeenCalledTimes(1);
        expect(d.onChange).toHaveBeenCalledWith(
            expect.objectContaining({ status: "Open", customStatusId: 2 })
        );
    });

    it("picking a custom status of another category sends that category and the id", () => {
        const d = open({ task: { status: "Open" } });
        fireEvent.click(item("In QA"));
        expect(d.onChange).toHaveBeenCalledWith(
            expect.objectContaining({ status: "WIP", customStatusId: 4 })
        );
    });

    it("picking the row the task already has changes nothing", () => {
        const d = open({ task: { status: "Open", customStatusId: 2 } });
        fireEvent.click(item("Ready"));
        expect(d.onChange).not.toHaveBeenCalled();
    });

    it("Open and Ready are two rows of one category: Ready is picked from Open, Open from Ready", () => {
        const d = open({ task: { status: "Open", customStatusId: 2 } });
        fireEvent.click(item("Open"));
        expect(d.onChange).toHaveBeenCalledWith(
            expect.objectContaining({ status: "Open", customStatusId: 1 })
        );
    });

    it("Deleted is still the Undo path, not a status write", () => {
        const d = open({ task: { status: "Open" } });
        fireEvent.click(item("Deleted"));
        expect(d.onDelete).toHaveBeenCalledTimes(1);
        expect(d.onChange).not.toHaveBeenCalled();
    });
});

describe("Rejected is not progress (MIP-2494), and reads Rejected", () => {
    const t = (id: number, status: string, parentTaskId: number | null): TaskTableProps =>
        ({
            id: String(id),
            title: `t${id}`,
            status,
            parentTaskId: parentTaskId == null ? null : String(parentTaskId),
            dueDate: null,
            tags: [],
            projectId: 1,
        }) as unknown as TaskTableProps;
    // root -> Open, Closed, Rejected ; Rejected has an Open child and a Closed child
    const rows = [
        t(1, "Open", null),
        t(2, "Open", 1),
        t(3, "Closed", 1),
        t(4, "Rejected", 1),
        t(5, "Open", 4),
        t(6, "Closed", 4),
    ];
    const graph = {
        rootTaskId: 1,
        tasks: rows,
        externalTasks: [],
        dependencyEdges: [],
    } as unknown as TaskGraph;

    it("the header overview counts the open and the closed task, not the rejected one", () => {
        const o = computeOverview(graph, new Map(), new Map());
        // 2 (open), 3 (closed), 6 (closed, kept under a Rejected parent). 4 is Rejected, and 5
        // under it reads Rejected too.
        expect(o.total).toBe(3);
        expect(o.closed).toBe(2);
    });

    it("the milestone card's badge agrees with the overview", () => {
        const counts = computeDescendantCounts(rows);
        expect(counts.get(1)).toEqual({ total: 3, closed: 2 });
    });

    it("the schedule words: a rejected task reads Rejected, a closed one Closed", () => {
        const label = (status: string) =>
            renderHook(
                () =>
                    useScheduleLabel(getScheduleStatus(null, "2020-01-01", status, "en"), status),
                { wrapper: ({ children }) => <CssVarsProvider>{children}</CssVarsProvider> }
            ).result.current;
        expect(label("Rejected")).toBe("Rejected");
        expect(label("Closed")).toBe("Closed");
        expect(label("Open")).toMatch(/Overdue/);
    });
});

describe("the card's edit: what is sent, and what the caches take", () => {
    const task = { status: "Open", customStatusId: 2 } as unknown as TaskTableProps;

    it("sends only what the edit names, and a picked status as custom_status", () => {
        expect(taskPatchOf({ title: "x" })).toEqual({ title: "x" });
        expect(taskPatchOf({ status: "WIP", statusCode: 3, customStatusId: 4 })).toEqual({
            status: "WIP",
            status_code: 3,
            custom_status: 4,
        });
        expect(taskPatchOf({ status: "WIP", statusCode: 3 })).toEqual({
            status: "WIP",
            status_code: 3,
        });
    });

    it("a picked status keeps its id in the row", () => {
        expect(applyTaskEdit(task, { status: "WIP", customStatusId: 4 })).toMatchObject({
            status: "WIP",
            customStatusId: 4,
        });
        expect(applyTaskEdit(task, { status: "Open", customStatusId: 1 })).toMatchObject({
            status: "Open",
            customStatusId: 1,
        });
    });

    it("any other write of status drops the id when the category changes, keeps it when not", () => {
        expect(applyTaskEdit(task, { status: "WIP" }).customStatusId).toBeNull();
        expect(applyTaskEdit(task, { status: "Open" }).customStatusId).toBe(2);
    });

    it("an edit that is not a status leaves the status and its id alone", () => {
        expect(applyTaskEdit(task, { title: "new" })).toMatchObject({
            title: "new",
            status: "Open",
            customStatusId: 2,
        });
    });
});
