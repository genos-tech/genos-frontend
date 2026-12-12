import { ScheduleHealth } from "./utils/scheduleStatus";

import { TaskDependencyRef, TaskTableProps } from "../../../types/tasks";
import { Sprint } from "../sprint-milestone/types";

// Editable fields that the node card can mutate. The diagram only
// touches scheduling + title; everything else (status, assignee,
// links, tags) stays in the full TaskPreview surface.
export type EditableFields = {
    title?: string;
    startDate?: string | null;
    dueDate?: string | null;
    status?: string;
    statusCode?: number | null;
    /** One of the project's own statuses, picked on the card (MIP-3035). */
    customStatusId?: number;
};

// Data attached to a `task` or `milestone` React Flow node. The card
// component reads `task` for display and calls back into the canvas
// via the handler props; the canvas owns network state.
export type TaskNodeData = {
    task: TaskTableProps;
    /** True for the root node — the milestone/task that opened the diagram. */
    isRoot: boolean;
    /**
     * True when this node matches `useTM.currentPreviewTaskId` — i.e.
     * the task whose preview pane the user opened the diagram from.
     * Used by the card to paint an "anchor" accent so the user can spot
     * "this is the one I came from" in a tree of many sibling tasks.
     * Distinct from `isRoot`: when the previewed task is a sub-task,
     * the diagram's root is the chain top (a milestone or parent), so
     * `isRoot` and `isCurrentPreview` light up different cards.
     */
    isCurrentPreview: boolean;
    /**
     * True when this node's task was created in THIS diagram session via the
     * card's "add sub-task / add task under milestone" button. Drives a
     * distinct (cyan) accent — separate from the purple `isCurrentPreview`
     * anchor and the amber `isAssignedToViewer` focus — so the user can
     * instantly spot the card they just added in a tree of many siblings.
     * Only ever set on freshly-created nodes; a graph reload from the server
     * keeps the highlight because the canvas tracks the created ids for the
     * lifetime of the open diagram.
     */
    isNewlyCreated?: boolean;
    /**
     * True while a card is hovered and this one is in its lineage: the card
     * itself, its ancestors up to the root and all its descendants (MIP-1278).
     * Drives the `lineage` look. Set by the canvas, never stored.
     */
    isInLineage?: boolean;
    /**
     * True when this node's task is assigned to the "viewer" the diagram was
     * opened to highlight (see `ModalTaskDiagram.highlightAssigneeId`). Opt-in:
     * only the dashboard's "Assigned Milestones" section sets it, so every
     * other diagram surface leaves it false. Drives a distinct focus color on
     * the card so the viewer can spot their own tasks/subtasks in the tree.
     */
    isAssignedToViewer?: boolean;
    /**
     * True for a task assigned to someone OTHER than the highlight viewer
     * (see `ModalTaskDiagram.highlightAssigneeId`). Opt-in like
     * `isAssignedToViewer`: set only in the dashboard's highlight mode. Such
     * nodes render dimmed + read-only — the same treatment as an external
     * ghost — so the viewer's own tasks stand out and other members' work
     * can't be edited from this focused view. Unassigned tasks and the root
     * milestone are never dimmed.
     */
    isDimmed?: boolean;
    /** The card sits in a milestone graph (MIP-3035): a milestone's status is picked on it, and
     *  it has no "add a task" button (the graph holds milestones only). */
    milestoneGraph?: boolean;
    /** A milestone card in a milestone graph: what its verdict is worked out from. */
    milestoneWork?: { tasks: TaskTableProps[]; dependencyEdges: TaskGraph["dependencyEdges"] };
    /** Mirrors `task.isMilestone`, surfaced for fast lookups during render. */
    isMilestone: boolean;
    /**
     * True when this node represents a task OUTSIDE the visible
     * descendant tree, included only because it has a dependency edge
     * with a visible node. Ghosts are read-only: no rename, no add,
     * no delete; clicking navigates to that task's preview (which
     * may require switching the current project first).
     */
    isExternal: boolean;
    /**
     * Sub-task counters used by the milestone variant. `closed` =
     * descendants with status === "Closed"; `total` excludes the
     * milestone itself.
     */
    closedDescendantCount: number;
    totalDescendantCount: number;
    /** Open-blocker count. Renders a small "blocked" badge when > 0. */
    openBlockerCount: number;
    /**
     * Sprint metadata for milestone nodes. Looked up by the canvas
     * from `useSM.projectSprints` via the milestone's `sprintId`.
     * Always null for non-milestone nodes.
     */
    sprint?: Sprint | null;
    /**
     * Project name shown in the card footer. For internal nodes the
     * canvas fills this from `usePM.currentProject.projectName` (all
     * internal tasks share the diagram's project). For external
     * ghosts it carries the ref's `projectName` so the card reads
     * "this blocker lives in PROJECT-X".
     */
    projectName?: string | null;
    onChange: (patch: EditableFields) => void | Promise<void>;
    onAddSubtask: () => void | Promise<void>;
    onDelete: () => void | Promise<void>;
    onOpenPreview: () => void;
};

// Two visually-distinct edge kinds. `structure` = parent-child (solid
// purple, no arrow). `dependency` = blocker → blocked (dashed amber,
// triangle arrow). The kind drives both the renderer used by React
// Flow and the service called on connect / reconnect / delete.
export type EdgeKind = "structure" | "dependency";

export type StructureEdgeData = {
    kind: "structure";
    /** Parent task id (TaskMaster.task_id). */
    parentTaskId: number;
    /** Child task id (TaskMaster.task_id). */
    childTaskId: number;
};

export type DependencyEdgeData = {
    kind: "dependency";
    /** Server-side TaskDependency.id, so we can DELETE on remove. */
    dependencyId: number;
    /** TaskMaster.task_id of the blocker. */
    blockerTaskId: number;
    /** TaskMaster.task_id of the blocked side. */
    blockedTaskId: number;
};

/**
 * What a graph draws. "tree" climbs from the anchor to the top of its parent
 * chain (the milestone) and draws everything under it. "task" draws only the
 * anchor and its subtasks: no milestone, no siblings (MIP-1094).
 */
export type TaskGraphScope = "tree" | "task";

/** What a graph draws: one milestone's tasks (the default), or every milestone of a project
 *  with the dependencies between them (MIP-3035). */
export type TaskGraphKind = "tasks" | "milestones";

/** A milestone's work, as the server counts it (Rejected and Deleted left out). */
export type MilestoneProgress = { total: number; closed: number };

// Shape returned by `loadTaskGraph`. The deps array is parallel to the
// tasks array — `deps[i]` belongs to `tasks[i]`. (Caller hydrates from
// these into nodes/edges.)
export type MilestoneWork = {
    /** By milestone-backing task id: every task under it (not the milestone's own row). */
    tasksByMilestone: ReadonlyMap<number, TaskTableProps[]>;
    /** Every row of the project, deleted ones too: the project's Workload reads statuses over
     *  all of them, as the dashboard does (MIP-3137). */
    projectTasks?: TaskTableProps[];
    /** Links of the milestones and of their open tasks, each once. */
    dependencyEdges: TaskGraph["dependencyEdges"];
};

/** The `rootTaskId` of a graph that has no root (a milestone graph): no task has this id. */
export const NO_ROOT_TASK_ID = -1;

export type TaskGraph = {
    /**
     * The task the tree is actually rooted at: the top of the parent
     * chain above the anchor the caller asked for, resolved from the
     * fetched rows rather than read off the stored `rootTaskId` column
     * (which can lag a milestone move). Consumers key "is root" and the
     * rollups off THIS, not off what they passed in — opening the
     * diagram from a sub-task passes that sub-task, and the root is its
     * milestone or parent.
     */
    rootTaskId: number;
    /** `milestones`: the project's milestones, no root (`rootTaskId` is `NO_ROOT_TASK_ID`), the
     *  progress of each from `milestoneProgress`. Absent or `tasks`: one milestone's tree. */
    kind?: TaskGraphKind;
    /** Per milestone-backing task id: the server's counts, drawn on its card instead of counts
     *  over the tasks of a tree (a milestone graph holds no tasks). `kind: "milestones"` only. */
    milestoneProgress?: ReadonlyMap<number, MilestoneProgress>;
    /** The tasks under each milestone and the links between them: what a milestone's verdict is
     *  worked out from (MIP-3136). Nothing here is drawn as a card. `kind: "milestones"` only. */
    milestoneWork?: MilestoneWork;
    /** Every task in the descendant tree, including the root. */
    tasks: TaskTableProps[];
    /**
     * Tasks that aren't in the descendant tree but are connected to it
     * via at least one dependency edge. Synthesized from
     * `TaskDependencyRef` data — they ARE NOT full TaskTableProps rows
     * from the project; just enough for the ghost card to render
     * (id / displayId / title / status / projectId / projectName / isMilestone).
     */
    externalTasks: TaskTableProps[];
    /** Dependency edges expressed once each: blocker → blocked. */
    dependencyEdges: Array<{
        dependencyId: number;
        blockerTaskId: number;
        blockedTaskId: number;
        /** Status of the OTHER endpoint, kept so the dependency edge
         *  renderer can dim resolved (Closed) blockers. */
        otherStatus: TaskDependencyRef["status"];
        /** What the server says the BLOCKER reads as (closed-ancestor rule, MIP-1549). Only
         *  set when the edge came from the blocked side's `blockedBy` list, where the ref IS
         *  the blocker; from the blocker's `blocking` list `otherStatus` is the BLOCKED
         *  task's, never the blocker's. */
        blockerStatus?: string | null;
    }>;
    /** True when some dependency edges could not be loaded (MIP-1416): the
     *  graph is drawn, but lines may be missing, and the canvas says so. */
    dependenciesIncomplete?: boolean;
};

// Handle ids — must stay in sync with the strings hardcoded inside
// TaskNodeCard. Exported so the canvas can disambiguate which kind of
// edge a fresh connection should become.
export const HANDLE = {
    structureTop: "s-top",
    structureBottom: "s-bottom",
    dependencyLeft: "d-left",
    dependencyRight: "d-right",
} as const;

/** The orange of a dependency: the edge's stroke and the dependency handles on
 *  the cards, one value so the two cannot drift apart. */
export const DEPENDENCY_COLOR = "#f97316";
/** The same edge while it is hovered or selected. */
export const DEPENDENCY_COLOR_ACTIVE = "#fbbf24";

export const isStructureHandle = (id: string | null | undefined) =>
    id === HANDLE.structureTop || id === HANDLE.structureBottom;

export const isDependencyHandle = (id: string | null | undefined) =>
    id === HANDLE.dependencyLeft || id === HANDLE.dependencyRight;

// Rollup published by the canvas after a graph load, consumed by the
// modal header pill. `null` for any field that can't be computed
// (e.g. no descendants, no scheduled tasks). All three are independent
// — a tree with descendants but no dates still shows progress; a tree
// with dates but no children still shows the date span.
export type ScheduleOverview = {
    /** The root's start_date when it has a due date, else the earliest among visible tasks. */
    spanStart: string | null;
    /** The root's own due date; without one, the latest due_date among visible tasks. */
    spanEnd: string | null;
    /** Inclusive duration in days when both ends are known. */
    spanDays: number | null;
    /** Total non-root descendants of the root node. */
    total: number;
    /** Of those descendants, how many are Closed. */
    closed: number;
    /**
     * Sprint linked to the root milestone (if the root is a milestone
     * with a sprint). Used by the modal header pill to surface
     * "Sprint N · start – end".
     */
    sprint?: Sprint | null;
    /** Tasks past their due date and still open. */
    overdueCount: number;
    /** Tasks open and due within the next 7 days (inclusive of today). */
    dueSoonCount: number;
    /** Tasks with at least one open blocker in the visible set. */
    blockedCount: number;
    /**
     * Milestone-level health verdict (On track / At risk / Behind).
     * Null when the canvas can't compute a window (no sprint and no
     * task dates). When non-null, callers also paint the
     * "expected-by-now" marker on the progress bar at `expectedPct`.
     */
    health: ScheduleHealth | null;
    /**
     * Daily remaining-task series across the milestone window. Filled
     * asynchronously after the graph loads (see `loadMilestoneBurndown`).
     * Null while in flight or when the endpoint returned nothing usable.
     */
    burndown: BurndownPoint[] | null;
};

/** Single point on the burndown trend. `remaining` is open-task count
 *  at end-of-day. Series is chronological. */
export type BurndownPoint = {
    date: string; // YYYY-MM-DD
    remaining: number;
};
