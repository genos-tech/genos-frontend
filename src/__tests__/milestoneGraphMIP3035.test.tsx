/**
 * MIP-3035: the graph of every milestone in a project.
 *
 *  - the loader: the project's milestones (no hierarchy), the dependencies between them, a ghost
 *    card for what sits on the far end of an edge, and each milestone's progress as the server
 *    counts it;
 *  - the nodes: the same hide-closed rule as the task graph, the server's numbers on the card,
 *    the dependencies drawn between milestones;
 *  - the cards: a milestone's status is picked on its card here, and there is no "add a task"
 *    button; in a task graph the milestone card is as it was;
 *  - the write: a milestone's status goes to the milestone's own record.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AvatarContextProvider } from "../components/ui/avatars/AvatarContext";
import { MilestoneNodeView } from "../features/tasks/diagram/components/MilestoneNodeCard";
import {
    buildNodesAndEdges,
    milestoneStatusInput,
    milestoneStatusTarget,
} from "../features/tasks/diagram/components/taskFlowCanvasHelpers";
import {
    loadMilestoneGraph,
    milestoneRowsOf,
    progressByBackingTask,
} from "../features/tasks/diagram/services/loadMilestoneGraph";
import { assembleDependencies } from "../features/tasks/diagram/services/loadTaskGraph";
import {
    NO_ROOT_TASK_ID,
    type TaskGraph,
    type TaskNodeData,
} from "../features/tasks/diagram/types";
import { projectStandings } from "../features/tasks/diagram/utils/milestoneVerdict";
import type { UserProps } from "../types/admin";
import type { TaskDependencyRef, TaskTableProps } from "../types/tasks";

const loaders = vi.hoisted(() => ({
    tasks: vi.fn(),
    deps: vi.fn(),
    list: vi.fn(),
}));
vi.mock("../features/tasks/diagram/services/loadTaskGraph", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../features/tasks/diagram/services/loadTaskGraph")>()),
    loadAllProjectTasks: (...args: unknown[]) => loaders.tasks(...args),
}));
vi.mock("../features/tasks/services/loadTaskDependencies", () => ({
    loadTaskDependenciesBatched: (...args: unknown[]) => loaders.deps(...args),
}));
vi.mock("../features/tasks/sprint-milestone/services/loadProjectMilestones", () => ({
    loadProjectMilestones: (...args: unknown[]) => loaders.list(...args),
}));
vi.mock("../hooks/tasks/useProjectStatuses", () => ({
    useProjectStatuses: () => ({ statuses: [], loaded: true, failed: false }),
}));

// `id` is a number here and a string on the row: the helper turns it.
type RowOver = Omit<Partial<TaskTableProps>, "id">;
const row = (over: RowOver & { id: number }): TaskTableProps =>
    ({
        title: `t${over.id}`,
        status: "Open",
        isMilestone: false,
        parentTaskId: null,
        milestoneId: null,
        projectId: 1,
        tags: [],
        ...over,
        id: String(over.id),
    }) as unknown as TaskTableProps;

const ms = (id: number, milestoneId: number, status = "Open", over: RowOver = {}) =>
    row({ id, isMilestone: true, milestoneId, status, ...over });

const ref = (
    dependencyId: number,
    otherTaskId: number,
    over: Partial<TaskDependencyRef> = {}
): TaskDependencyRef => ({
    dependencyId,
    otherTaskId,
    displayId: `X-${otherTaskId}`,
    projectId: 1,
    projectName: "P",
    title: `other ${otherTaskId}`,
    status: { status: "Open" } as TaskDependencyRef["status"],
    assigneeUserId: null,
    isMilestone: false,
    ...over,
});

const ME = { userId: "me" } as unknown as UserProps;

beforeEach(() => {
    loaders.tasks.mockReset();
    loaders.deps.mockReset();
    loaders.list.mockReset();
});

describe("the milestone rows of a project", () => {
    it("keeps the milestones' backing rows, without a parent, and drops tasks and deleted ones", () => {
        const rows = milestoneRowsOf([
            ms(10, 1),
            ms(11, 2, "Closed"),
            ms(12, 3, "Deleted"),
            row({ id: 13 }),
            ms(14, 4, "Open", { parentTaskId: "10" } as Partial<TaskTableProps>),
        ]);
        expect(rows.map((t) => String(t.id))).toEqual(["10", "11", "14"]);
        expect(rows.every((t) => t.parentTaskId === null)).toBe(true);
    });

    it("reads the server's counts by the milestone's backing task, and skips a legacy row", () => {
        const map = progressByBackingTask([
            { taskId: 10, tasksTotal: 5, tasksClosed: 2 },
            { taskId: null, tasksTotal: 9, tasksClosed: 9 },
            { taskId: 11 },
        ]);
        expect(map.get(10)).toEqual({ total: 5, closed: 2 });
        expect(map.get(11)).toEqual({ total: 0, closed: 0 });
        expect(map.size).toBe(2);
    });
});

describe("the dependencies of a set of drawn tasks", () => {
    it("each edge once, with a ghost for the far end of an edge that is not drawn", () => {
        const edges = assembleDependencies([10, 11], new Set([10, 11]), {
            10: { blocking: [ref(1, 11, { isMilestone: true }), ref(2, 99)], blockedBy: [] },
            11: { blocking: [], blockedBy: [ref(1, 10, { isMilestone: true }), ref(3, 98)] },
        });
        expect(
            edges.dependencyEdges.map((e) => [e.dependencyId, e.blockerTaskId, e.blockedTaskId])
        ).toEqual([
            [1, 10, 11],
            [2, 10, 99],
            [3, 98, 11],
        ]);
        expect(edges.externalTasks.map((t) => String(t.id)).sort()).toEqual(["98", "99"]);
        // The ref of a blocked-by edge IS the blocker: its status is the blocker's.
        expect(edges.dependencyEdges[2].blockerStatus).toBeTruthy();
        expect(edges.dependencyEdges[0].blockerStatus).toBeUndefined();
    });

    it("no lookup at all: no edges, no ghosts", () => {
        expect(assembleDependencies([10], new Set([10]), undefined)).toEqual({
            dependencyEdges: [],
            externalTasks: [],
        });
    });
});

describe("loadMilestoneGraph", () => {
    const set = () => {
        loaders.tasks.mockResolvedValue([
            ms(10, 1),
            ms(11, 2, "Closed"),
            row({ id: 20, parentTaskId: "10", milestoneId: 1 }),
        ]);
        loaders.deps.mockResolvedValue({
            byTask: {
                10: { blocking: [ref(1, 11, { isMilestone: true })], blockedBy: [ref(2, 77)] },
                11: { blocking: [], blockedBy: [ref(1, 10, { isMilestone: true })] },
            },
            failedIds: [],
        });
        loaders.list.mockResolvedValue({
            milestones: [
                { taskId: 10, tasksTotal: 4, tasksClosed: 1 },
                { taskId: 11, tasksTotal: 2, tasksClosed: 2 },
            ],
        });
    };

    it("the project's milestones with no root, the edges between them, a ghost for a task, and the server's progress", async () => {
        set();
        const graph = (await loadMilestoneGraph(ME, 1, "tok")) as TaskGraph;
        expect(graph.kind).toBe("milestones");
        expect(graph.rootTaskId).toBe(NO_ROOT_TASK_ID);
        expect(graph.tasks.map((t) => String(t.id))).toEqual(["10", "11"]);
        expect(graph.dependencyEdges.map((e) => [e.blockerTaskId, e.blockedTaskId])).toEqual([
            [10, 11],
            [77, 10],
        ]);
        expect(graph.externalTasks.map((t) => String(t.id))).toEqual(["77"]);
        expect(graph.milestoneProgress?.get(10)).toEqual({ total: 4, closed: 1 });
        expect(graph.dependenciesIncomplete).toBe(false);
        // One lookup: the milestones, and the open tasks of the open ones for their verdicts.
        expect(loaders.deps).toHaveBeenCalledWith([10, 11, 20], "tok");
        expect(graph.milestoneWork?.tasksByMilestone.get(10)?.map((t) => String(t.id))).toEqual([
            "20",
        ]);
        expect(loaders.list).toHaveBeenCalledWith(1, "tok");
    });

    it("reads each blocker's own status, so a closed milestone holds nothing up (MIP-3136)", async () => {
        set();
        loaders.tasks.mockResolvedValue([
            ms(9, 1, "Closed"),
            ms(10, 2),
            row({ id: 20, parentTaskId: "10", milestoneId: 2 }),
        ]);
        // Answered from the closed blocker's side first: that list carries the BLOCKED status.
        const blocked = ref(5, 10, { isMilestone: true });
        loaders.deps.mockResolvedValue({
            byTask: { 9: { blocking: [blocked], blockedBy: [] } },
            failedIds: [],
        });
        const graph = (await loadMilestoneGraph(ME, 1, "tok")) as TaskGraph;
        expect(graph.milestoneWork?.dependencyEdges[0].blockerStatus).toBe("Closed");
        const standing = projectStandings(graph, "2026-12-14", new Map([[10, "2026-12-18"]]));
        expect(standing.rows.map((r) => [r.taskId, r.verdict, r.waiting])).toEqual([
            [10, "ok", 0],
        ]);
    });

    it("says so when the dependencies could not all be loaded, instead of drawing unconnected cards", async () => {
        set();
        loaders.deps.mockResolvedValue({ byTask: {}, failedIds: [10] });
        expect(
            ((await loadMilestoneGraph(ME, 1, "tok")) as TaskGraph).dependenciesIncomplete
        ).toBe(true);
        loaders.deps.mockResolvedValue(undefined);
        expect(
            ((await loadMilestoneGraph(ME, 1, "tok")) as TaskGraph).dependenciesIncomplete
        ).toBe(true);
    });

    it("no project rows: no graph", async () => {
        loaders.tasks.mockResolvedValue(null);
        expect(await loadMilestoneGraph(ME, 1, "tok")).toBeNull();
    });

    it("draws the milestones even when the milestone list does not answer", async () => {
        set();
        loaders.list.mockResolvedValue(undefined);
        const graph = (await loadMilestoneGraph(ME, 1, "tok")) as TaskGraph;
        expect(graph.tasks).toHaveLength(2);
        expect(graph.milestoneProgress?.size).toBe(0);
    });
});

describe("the nodes of a milestone graph", () => {
    const handlers = {
        onChange: () => undefined,
        onAddSubtask: () => undefined,
        onDelete: () => undefined,
        onOpenPreview: () => undefined,
    };
    const graph = {
        kind: "milestones",
        rootTaskId: NO_ROOT_TASK_ID,
        tasks: [ms(10, 1), ms(11, 2, "Closed"), ms(12, 3, "Rejected"), ms(13, 4)],
        externalTasks: [row({ id: 77, projectId: 2 }), row({ id: 78, status: "Closed" })],
        dependencyEdges: [
            { dependencyId: 1, blockerTaskId: 10, blockedTaskId: 11, otherStatus: undefined },
            { dependencyId: 2, blockerTaskId: 77, blockedTaskId: 10, otherStatus: undefined },
            { dependencyId: 3, blockerTaskId: 10, blockedTaskId: 13, otherStatus: undefined },
            { dependencyId: 4, blockerTaskId: 78, blockedTaskId: 11, otherStatus: undefined },
        ],
        milestoneProgress: new Map([
            [10, { total: 6, closed: 2 }],
            [13, { total: 3, closed: 0 }],
        ]),
    } as unknown as TaskGraph;
    const build = (hideClosed: boolean) =>
        buildNodesAndEdges(graph, null, new Map(), new Map(), "P", handlers, hideClosed, null);
    const dataOf = (nodes: ReturnType<typeof build>["nodes"], id: string) =>
        nodes.find((n) => n.id === id)?.data as unknown as TaskNodeData;

    it("by default the closed and the rejected milestones are hidden, with the ghosts and edges that hung on them", () => {
        const { nodes, edges } = build(true);
        expect(nodes.map((n) => n.id).sort()).toEqual(["10", "13", "77"]);
        expect(edges.map((e) => e.id).sort()).toEqual(["d-2", "d-3"]);
    });

    it("with closed shown, every milestone is drawn and the edge between two milestones too", () => {
        const { nodes, edges } = build(false);
        expect(nodes.map((n) => n.id).sort()).toEqual(["10", "11", "12", "13", "77", "78"]);
        expect(edges.map((e) => e.id).sort()).toEqual(["d-1", "d-2", "d-3", "d-4"]);
    });

    it("a milestone card carries the server's progress and no root; a ghost is a read-only task card", () => {
        const { nodes } = build(true);
        const a = dataOf(nodes, "10");
        expect([a.totalDescendantCount, a.closedDescendantCount]).toEqual([6, 2]);
        expect([a.isRoot, a.isMilestone, a.isExternal, a.milestoneGraph]).toEqual([
            false,
            true,
            false,
            true,
        ]);
        expect(nodes.find((n) => n.id === "10")?.type).toBe("milestone");
        const ghost = dataOf(nodes, "77");
        expect([ghost.isExternal, ghost.isMilestone]).toEqual([true, false]);
        expect(nodes.find((n) => n.id === "77")?.type).toBe("task");
    });

    it("a milestone without a count draws none, and a task graph still counts its own tree", () => {
        const { nodes } = build(false);
        expect(dataOf(nodes, "12").totalDescendantCount).toBe(0);
        const treeGraph = {
            rootTaskId: 10,
            tasks: [
                ms(10, 1),
                row({ id: 20, parentTaskId: "10" }),
                row({ id: 21, parentTaskId: "10", status: "Closed" }),
            ],
            externalTasks: [],
            dependencyEdges: [],
        } as unknown as TaskGraph;
        const tree = buildNodesAndEdges(
            treeGraph,
            null,
            new Map(),
            new Map(),
            "P",
            handlers,
            false,
            null
        );
        const root = dataOf(tree.nodes, "10");
        expect([root.totalDescendantCount, root.closedDescendantCount, root.isRoot]).toEqual([
            2,
            1,
            true,
        ]);
        expect(root.milestoneGraph).toBeUndefined();
    });
});

describe("a milestone's status is written to the milestone", () => {
    const milestoneRow = { isMilestone: true, milestoneId: 4 };

    it("in a milestone graph a status pick of a milestone goes to its milestone record", () => {
        expect(milestoneStatusTarget("milestones", milestoneRow, { status: "WIP" })).toBe(4);
        expect(milestoneStatusTarget("milestones", milestoneRow, { customStatusId: 9 })).toBe(4);
    });

    it("anything else is the task row's: another field, a task, a task graph, a row with no milestone", () => {
        expect(milestoneStatusTarget("milestones", milestoneRow, { title: "x" })).toBeNull();
        expect(
            milestoneStatusTarget(
                "milestones",
                { isMilestone: false, milestoneId: 4 },
                { status: "WIP" }
            )
        ).toBeNull();
        expect(milestoneStatusTarget("tasks", milestoneRow, { status: "WIP" })).toBeNull();
        expect(
            milestoneStatusTarget(
                "milestones",
                { isMilestone: true, milestoneId: null },
                { status: "WIP" }
            )
        ).toBeNull();
        expect(milestoneStatusTarget("milestones", undefined, { status: "WIP" })).toBeNull();
    });

    it("sends what the milestone preview's status picker sends", () => {
        expect(milestoneStatusInput({ status: "WIP", statusCode: 2, customStatusId: 9 })).toEqual({
            status: "WIP",
            statusCode: 2,
            customStatusId: 9,
        });
        expect(milestoneStatusInput({ status: "Closed" })).toEqual({ status: "Closed" });
        expect(milestoneStatusInput({ title: "x" })).toEqual({});
    });
});

describe("the milestone card", () => {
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
    const data = (over: Partial<TaskNodeData> = {}): TaskNodeData => ({
        task: ms(10, 1, "Open", { displayId: "QR-1", title: "Launch" } as Partial<TaskTableProps>),
        isRoot: false,
        isCurrentPreview: false,
        isMilestone: true,
        isExternal: false,
        closedDescendantCount: 1,
        totalDescendantCount: 4,
        openBlockerCount: 0,
        projectName: null,
        onChange: vi.fn(),
        onAddSubtask: vi.fn(),
        onDelete: vi.fn(),
        onOpenPreview: vi.fn(),
        ...over,
    });

    it("in a milestone graph its status is a menu: picking one changes it, and there is no Deleted", () => {
        const d = data({ milestoneGraph: true });
        render(withContext(<MilestoneNodeView data={d} />));
        fireEvent.click(screen.getByRole("button", { name: /Open/ }));
        const names = screen.getAllByRole("menuitem").map((el) => el.textContent);
        expect(names).toEqual(["Open", "WIP", "Blocked", "Pending", "Closed", "Rejected"]);
        const wip = screen.getAllByRole("menuitem").find((el) => within(el).queryByText("WIP"));
        fireEvent.click(wip as HTMLElement);
        expect(d.onChange).toHaveBeenCalledWith(expect.objectContaining({ status: "WIP" }));
        expect(d.onDelete).not.toHaveBeenCalled();
    });

    it("in a milestone graph it has no add-a-task button, since the graph holds milestones only", () => {
        const d = data({ milestoneGraph: true });
        const { container } = render(withContext(<MilestoneNodeView data={d} />));
        expect(container.querySelector('[data-testid="AddRoundedIcon"]')).toBeNull();
    });

    it("in a task graph the milestone card is as it was: a plain status and the add button", () => {
        const d = data();
        const { container } = render(withContext(<MilestoneNodeView data={d} />));
        expect(container.querySelectorAll("button[aria-haspopup]").length).toBe(0);
        const add = container.querySelector('[data-testid="AddRoundedIcon"]')?.closest("button");
        expect(add).toBeTruthy();
        fireEvent.click(add as HTMLElement);
        expect(d.onAddSubtask).toHaveBeenCalledTimes(1);
    });
});
