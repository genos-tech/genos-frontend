import { UserProps } from "../../../../types/admin";
import { TaskDependencyRef, TaskTableProps } from "../../../../types/tasks";
import { loadProjectTasks } from "../../services/loadProjectTasks";
import { loadProjectTasksFromApi } from "../../services/loadProjectTasksFromApi";
import { loadTaskDependenciesBatched } from "../../services/loadTaskDependencies";
import { popSpecificProjectTasks } from "../../services/popSpecificProjectTasks";
import { taskTypes } from "../../types/TaskTableTypes";
import { refEffectiveStatus } from "../../utils/blockerStatus";
import { TaskGraph, TaskGraphScope } from "../types";

const MAX_DEPTH = 10; // mirrors backend `_cascade_tree_position_to_subtasks`

// Deeper than MAX_DEPTH: walking UP a chain is bounded by how deep the
// anchor sits, and bailing early would anchor the diagram mid-chain.
const MAX_ANCESTOR_DEPTH = 64;

/**
 * The top of the parent chain the anchor task sits in, resolved by
 * walking `parentTaskId` through the tasks we just fetched.
 *
 * Callers pass whatever task the user opened the diagram from, which may
 * be a leaf sub-task. The diagram has to anchor on the WHOLE hierarchy —
 * the milestone, the parent, the siblings — so it needs the chain top.
 *
 * This is deliberately computed rather than read from the stored
 * `rootTaskId`: that column is denormalized, and a row whose ancestor
 * moved between milestones can still be carrying the root it had before
 * the move. Trusting it meant opening the diagram on a tree the task had
 * already left (or, when the column was null, on the lone leaf itself).
 * The project's tasks are already in hand here, so walking up costs
 * nothing.
 */
const resolveChainTop = (anchorTaskId: number, byId: Map<number, TaskTableProps>): number => {
    let current = anchorTaskId;
    const visited = new Set<number>([current]);
    for (let hop = 0; hop < MAX_ANCESTOR_DEPTH; hop++) {
        const task = byId.get(current);
        if (!task || task.parentTaskId == null) return current;
        const parentId = Number(task.parentTaskId);
        // A parent outside the fetched set (deleted, or in another
        // project) makes the current row the highest one we can render.
        if (!byId.has(parentId)) return current;
        // Corrupt data: a cycle. Anchor here rather than spin.
        if (visited.has(parentId)) return current;
        visited.add(parentId);
        current = parentId;
    }
    return current;
};

export const indexById = (allTasks: TaskTableProps[]): Map<number, TaskTableProps> => {
    const byId = new Map<number, TaskTableProps>();
    for (const t of allTasks) {
        if (t.id != null) byId.set(Number(t.id), t);
    }
    return byId;
};

/** Collect the root + every descendant via BFS over parent_task_id. */
export const collectDescendantTree = (
    rootTaskId: number,
    allTasks: TaskTableProps[],
    byId: Map<number, TaskTableProps>
): TaskTableProps[] => {
    const byParent = new Map<number, TaskTableProps[]>();
    for (const t of allTasks) {
        const pid = t.parentTaskId == null ? null : Number(t.parentTaskId);
        if (pid == null) continue;
        const bucket = byParent.get(pid) ?? [];
        bucket.push(t);
        byParent.set(pid, bucket);
    }

    const out: TaskTableProps[] = [];
    const visited = new Set<number>();
    const root = byId.get(rootTaskId);
    if (!root) return [];
    out.push(root);
    visited.add(rootTaskId);

    let frontier = [rootTaskId];
    for (let depth = 0; depth < MAX_DEPTH && frontier.length > 0; depth++) {
        const next: number[] = [];
        for (const parentId of frontier) {
            const kids = byParent.get(parentId) ?? [];
            for (const k of kids) {
                if (k.id == null) continue;
                const kid = Number(k.id);
                if (visited.has(kid)) continue;
                visited.add(kid);
                out.push(k);
                next.push(kid);
            }
        }
        frontier = next;
    }
    return out;
};

/**
 * Synthesize a minimal TaskTableProps shape from a TaskDependencyRef
 * so we can render a ghost card for an external endpoint. The fields
 * the card renders all exist on the ref (id, displayId, title,
 * status, projectId, projectName, isMilestone). Other fields are
 * filled with safe defaults — the ghost is read-only so they're
 * never edited.
 */
export const refToGhostTask = (ref: TaskDependencyRef): TaskTableProps => {
    const statusLabel = ref.status?.status ?? null;
    return {
        id: String(ref.otherTaskId),
        displayId: ref.displayId,
        title: ref.title,
        priority: null,
        effortLevel: null,
        createdDate: null,
        updatedAt: null,
        dueDate: null,
        startDate: null,
        daysLeft: null,
        status: statusLabel,
        assigneeId: ref.assigneeUserId != null ? String(ref.assigneeUserId) : null,
        assigneeEmail: null,
        assigneeName: null,
        assigneeImgPath: null,
        parentTaskId: null,
        rootTaskId: null,
        threadId: null,
        tags: [],
        concatTags: null,
        teamId: null,
        projectId: ref.projectId,
        // Stash projectName on the row so the ghost card can show
        // "blocker lives in PROJECT-X" — the canvas reads it via a
        // cast (TaskTableProps proper has no `projectName` field;
        // ghosts are the only producer of one inside this graph).
        projectName: ref.projectName ?? null,
        isMilestone: ref.isMilestone,
        milestoneId: null,
        sprintId: null,
    } as TaskTableProps & { projectName?: string | null };
};

/**
 * The project's rows, the way the task table gets them (MIP-1416): bring the
 * browser's copy up to date with a changes-since request, then read it.
 *
 * It used to ask the server for the WHOLE project on every open and every
 * refresh. That answer is cached on the server for a few minutes and dropped by
 * any task write in the project, so in a busy project most opens paid for a
 * cold one: Ken's 7-second first open of a 288-task milestone in a 1,302-task
 * project. A changes-since request sends only what moved.
 *
 * The browser copy is as fresh as the table's: the same sync runs first, and it
 * heals itself when the server's count or id sum disagrees with it. If that
 * path fails (no worker, a sync error) or finds nothing, the full request is
 * still made, so the diagram never shows less than it did.
 */
export const loadAllProjectTasks = async (
    myself: UserProps,
    projectId: number,
    accessToken: string | null
): Promise<TaskTableProps[] | null> => {
    try {
        // Every status: the tree is drawn with its Closed subtasks (MIP-2000: the table's
        // own load is for the ongoing statuses only).
        await loadProjectTasks(myself, projectId, accessToken, null);
        const rows = await popSpecificProjectTasks(projectId, taskTypes.all.statuses);
        if (Array.isArray(rows) && rows.length > 0) return rows;
    } catch (error: unknown) {
        console.warn("[loadTaskGraph] cached project tasks unavailable; loading in full", error);
    }
    const response = await loadProjectTasksFromApi(myself, projectId, accessToken, null);
    return Array.isArray(response?.tasks) ? (response.tasks as TaskTableProps[]) : null;
};

/**
 * The dependency edges between the drawn tasks, and a ghost card for every task on the far end of
 * an edge that is not drawn. Each edge once: the blocker's `blocking` list and the blocked task's
 * `blockedBy` list are the same row. Shared by the tree graph and the milestone graph (MIP-3035).
 */
export const assembleDependencies = (
    ownerTaskIds: readonly number[],
    drawnIds: ReadonlySet<number>,
    depsByTask:
        | Record<number, { blocking: TaskDependencyRef[]; blockedBy: TaskDependencyRef[] }>
        | undefined
): { dependencyEdges: TaskGraph["dependencyEdges"]; externalTasks: TaskTableProps[] } => {
    const seen = new Set<number>();
    const dependencyEdges: TaskGraph["dependencyEdges"] = [];
    // Map keyed by the external task id so ghosts are deduped when
    // multiple visible tasks reference the same outside endpoint.
    const externalById = new Map<number, TaskTableProps>();

    ownerTaskIds.forEach((ownerTaskId) => {
        const res = depsByTask?.[ownerTaskId];
        if (!res) return;

        // Owner's "blocking" list: owner blocks otherTask.
        for (const d of res.blocking) {
            if (seen.has(d.dependencyId)) continue;
            seen.add(d.dependencyId);
            if (!drawnIds.has(d.otherTaskId)) {
                if (!externalById.has(d.otherTaskId)) {
                    externalById.set(d.otherTaskId, refToGhostTask(d));
                }
            }
            dependencyEdges.push({
                dependencyId: d.dependencyId,
                blockerTaskId: ownerTaskId,
                blockedTaskId: d.otherTaskId,
                otherStatus: d.status,
            });
        }

        // Owner's "blockedBy" list: otherTask blocks owner.
        for (const d of res.blockedBy) {
            if (seen.has(d.dependencyId)) continue;
            seen.add(d.dependencyId);
            if (!drawnIds.has(d.otherTaskId)) {
                if (!externalById.has(d.otherTaskId)) {
                    externalById.set(d.otherTaskId, refToGhostTask(d));
                }
            }
            dependencyEdges.push({
                dependencyId: d.dependencyId,
                blockerTaskId: d.otherTaskId,
                blockedTaskId: ownerTaskId,
                otherStatus: d.status,
                // The ref is the blocker here, so the server's reading of it (a blocker under a
                // Closed parent reads Closed) is its status for the blocker count (MIP-1549).
                blockerStatus: refEffectiveStatus(d),
            });
        }
    });

    return { dependencyEdges, externalTasks: Array.from(externalById.values()) };
};

/**
 * Each outside task with the name of the milestone it sits in, when that is another one than the
 * graph's and its row is in this project (MIP-3145). No extra request: the rows are in hand.
 */
export const withMilestoneNames = (
    ghosts: TaskTableProps[],
    byId: ReadonlyMap<number, TaskTableProps>,
    root: TaskTableProps | undefined
): TaskTableProps[] => {
    const names = new Map<number, string>();
    for (const t of byId.values())
        if (t.isMilestone && t.milestoneId != null && t.title) names.set(t.milestoneId, t.title);
    return ghosts.map((ghost) => {
        const id = byId.get(Number(ghost.id))?.milestoneId;
        const name = id != null && id !== root?.milestoneId ? names.get(id) : undefined;
        return name ? { ...ghost, milestoneName: name } : ghost;
    });
};

/**
 * Compose the data the diagram needs:
 *  1. The project's tasks (`loadAllProjectTasks`: the browser's copy, synced).
 *  1b. Resolve the chain top above `anchorTaskId` (see
 *     `resolveChainTop`) — callers may hand us a leaf sub-task.
 *  2. BFS-filter to the root's descendant tree.
 *  3. Fetch dependency edges for every task in the visible set in
 *     parallel; flatten into a single dedup'd edge list (each edge
 *     appears once — the blocker side returns it as "blocking", the
 *     blocked side as "blockedBy", same row).
 *  4. For any dependency edge whose other endpoint is OUTSIDE the
 *     visible set, synthesize a ghost task from the ref data so the
 *     edge has somewhere to land on the canvas.
 */
export const loadTaskGraph = async (
    myself: UserProps,
    projectId: number,
    anchorTaskId: number,
    accessToken: string | null,
    // "task" starts at the anchor itself instead of climbing to the chain top, so
    // the graph is the anchor and its subtasks. Same fetch; fewer dependency lookups.
    scope: TaskGraphScope = "tree"
): Promise<TaskGraph | null> => {
    const allTasks = await loadAllProjectTasks(myself, projectId, accessToken);
    if (!allTasks) return null;

    const byId = indexById(allTasks);
    const rootTaskId = scope === "task" ? anchorTaskId : resolveChainTop(anchorTaskId, byId);

    const visibleTasks = collectDescendantTree(rootTaskId, allTasks, byId);
    if (visibleTasks.length === 0) return null;

    const visibleIds = new Set(visibleTasks.map((t) => Number(t.id)));

    // One batched request per 500 tasks, a few at a time — per-node GETs
    // meant N requests + N CORS preflights for a single diagram open. A batch
    // that fails twice leaves its tasks without edges, and the graph says so
    // (`dependenciesIncomplete`) instead of drawing them as unconnected.
    const visibleTaskIds = visibleTasks.filter((t) => t.id != null).map((t) => Number(t.id));
    const batch = await loadTaskDependenciesBatched(visibleTaskIds, accessToken);
    const depsByTask = batch?.byTask;

    const { dependencyEdges, externalTasks } = assembleDependencies(
        visibleTaskIds,
        visibleIds,
        depsByTask
    );

    return {
        rootTaskId,
        tasks: visibleTasks,
        externalTasks: withMilestoneNames(externalTasks, byId, byId.get(rootTaskId)),
        dependencyEdges,
        dependenciesIncomplete: !batch || batch.failedIds.length > 0,
    };
};
