import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useAuth } from "../../../../context/authState";
import { invalidateCachedFullTask } from "../../../../db/services/task-full.service";
import { useUrlLinkModal } from "../../../../hooks/common/UrlLinkModalContext";
import { onUrlLinkModalClosed } from "../../../../hooks/common/urlLinkModalEvents";
import { ProjectManagementState } from "../../../../hooks/common/useProjectManagement";
import { useUndoHidden } from "../../../../hooks/common/useUndoableAction";
import { SprintMilestoneManagementState } from "../../../../hooks/tasks/useSprintMilestoneManagement";
import { TaskManagementState } from "../../../../hooks/tasks/useTaskManagement";
import { useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { UserProps } from "../../../../types/admin";
import { TaskTableProps } from "../../../../types/tasks";
import { inWebPart } from "../../../webPart/webPart";
import { useDeleteTask } from "../../hooks/useDeleteTask";
import { addTask } from "../../services/addTask";
import { onTaskTouched } from "../../services/taskEvents";
import { forgetInFlightTask } from "../../services/taskLoadInFlight";
import { updateMilestone } from "../../sprint-milestone/services/updateMilestone";
import { overlayGraphDeletes, pendingDeleteSignature } from "../../utils/pendingTaskDelete";
import {
    applyTaskEdit,
    buildOpenBlockerCountByTask,
    buildSprintLookup,
    computeOverview,
    milestoneDateTarget,
    milestoneStatusInput,
    milestoneStatusTarget,
    taskPatchOf,
} from "../components/taskFlowCanvasHelpers";
import { DIAGRAM_LIFT, URL_LINK_MODAL_DEFAULT_Z } from "../diagramZIndex";
import { createDiagramSubtask } from "../services/createDiagramSubtask";
import { loadMilestoneBurndown } from "../services/loadMilestoneBurndown";
import { loadMilestoneGraph } from "../services/loadMilestoneGraph";
import { loadTaskGraph } from "../services/loadTaskGraph";
import { patchTaskFields } from "../services/patchTaskFields";
import {
    EditableFields,
    ScheduleOverview,
    TaskGraph,
    TaskGraphKind,
    TaskGraphScope,
} from "../types";

export type UseTaskGraphDataOptions = {
    myself: UserProps;
    projectId: number;
    /** Anchor task; ignored for a milestone graph. */
    rootTaskId: number;
    scope?: TaskGraphScope;
    graphKind?: TaskGraphKind;
    useTM: TaskManagementState;
    usePM: ProjectManagementState;
    useSM?: SprintMilestoneManagementState;
    onCloseModal: () => void;
    /** The enclosing dialog's effective z (`useDiagramZIndex()` inside the dialog; the modal
     *  passes its own, because it renders the provider and so cannot read it). */
    diagramZIndex: number;
    /** False while the diagram is closed: nothing loads, and what was loaded is dropped. */
    enabled?: boolean;
    /** Compute the header overview (and fetch its burndown). Off for a canvas with no header. */
    withOverview?: boolean;
};

/** A canvas re-layout the data asked for: `fit` re-frames the camera, an in-place edit does not. */
export type LayoutRequest = { id: number; fit: boolean };

export type TaskGraphData = {
    /** The loaded graph with pending (Undo-able) deletes applied. Null before the first load. */
    graph: TaskGraph | null;
    loading: boolean;
    error: string | null;
    setError: (error: string | null) => void;
    /** Header overview (progress, counts, health); null while loading or when not asked for. */
    overview: ScheduleOverview | null;
    /** Reload the graph. A canvas re-layout follows unless `layout` is false; the camera only
     *  re-frames with `fit`. Resolves the graph, or null when it could not be loaded. */
    refresh: (opts?: { fit?: boolean; layout?: boolean }) => Promise<TaskGraph | null>;
    /** Save an edit and mirror it into every cache. True once saved, false when refused. */
    changeTask: (taskId: number, patch: EditableFields, failureText?: string) => Promise<boolean>;
    addSubtask: (parentTaskId: number) => Promise<void>;
    /** Save "`blocked` waits on `blocker`". The new link's id, or null when it was refused. */
    addLink: (blockerTaskId: number, blockedTaskId: number) => Promise<number | null>;
    /** Remove a saved link. True once removed. */
    removeLink: (dependencyId: number, blockedTaskId: number) => Promise<boolean>;
    deleteTask: (taskId: number) => void;
    openPreview: (taskId: number) => void;
    /** The last-loaded graph, raw (pending deletes not applied), always current. */
    getGraph: () => TaskGraph | null;
    /** Bumps whenever the canvas should lay the graph out again. */
    layoutRequest: LayoutRequest;
    /** Tasks created during this session; their cards keep the "new" accent. */
    newTaskIdsRef: { readonly current: Set<number> };
};

/**
 * The data behind the task graph: loading, the edits a card can make, refresh and the header
 * overview. React Flow state (nodes, edges, layout, viewport, hover) stays in the canvas, so a
 * second view can draw the same data.
 */
export const useTaskGraphData = ({
    myself,
    projectId,
    rootTaskId,
    scope = "tree",
    graphKind = "tasks",
    useTM,
    usePM,
    useSM,
    onCloseModal,
    diagramZIndex,
    enabled = true,
    withOverview = true,
}: UseTaskGraphDataOptions): TaskGraphData => {
    const { accessToken } = useAuth();
    const { t } = useTranslation(withTasks);
    const urlLinkModal = useUrlLinkModal();

    const [loadedGraph, setLoadedGraph] = useState<TaskGraph | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [overview, setOverview] = useState<ScheduleOverview | null>(null);
    const [layoutRequest, setLayoutRequest] = useState<LayoutRequest>({ id: 0, fit: false });

    // The snapshot every mutation handler reads and every re-layout rebuilds from. A ref, so a
    // handler sees the write of the one before it without waiting for a render.
    const graphRef = useRef<TaskGraph | null>(null);
    // The project's working days go with the graph, so every view that reads it counts in them
    // (MIP-3182). Read through a ref: the loaders below are not rebuilt when the list loads.
    const workingDays = usePM.teamProjects?.find((p) => p.projectId === projectId)?.workingDays;
    const workingDaysRef = useRef(workingDays);
    workingDaysRef.current = workingDays;
    const commitGraph = useCallback((loaded: TaskGraph | null) => {
        const graph = loaded && { ...loaded, workingDays: workingDaysRef.current };
        graphRef.current = graph;
        setLoadedGraph(graph);
    }, []);
    const requestLayout = useCallback((fit: boolean) => {
        setLayoutRequest((prev) => ({ id: prev.id + 1, fit }));
    }, []);
    const getGraph = useCallback(() => graphRef.current, []);

    // The days can arrive after the graph (the project list still loading) or change while it
    // is open: stamp the graph again, and lay the canvas out so its cards count in them too.
    const workingDaysKey = workingDays?.join();
    useEffect(() => {
        const current = graphRef.current;
        if (!current || current.workingDays?.join() === workingDaysKey) return;
        commitGraph(current);
        requestLayout(false);
    }, [workingDaysKey, commitGraph, requestLayout]);

    // Task ids created during THIS session (a card's add-subtask button): their cards get the
    // "newly created" accent. A ref that only grows, so it lasts until the diagram is closed.
    const newTaskIdsRef = useRef<Set<number>>(new Set());

    // Tasks whose delete waits behind its Undo toast (MIP-1303).
    const undoHidden = useUndoHidden();
    const undoHiddenRef = useRef(undoHidden);
    undoHiddenRef.current = undoHidden;

    // The overview of the graph WITH the pending deletes applied: a card waiting behind its Undo
    // toast does not count in "0/1". The burndown arrives later (its own request), so the last
    // one is kept for a re-publish that only follows a delete starting or ending.
    const burndownRef = useRef<ScheduleOverview["burndown"]>(null);
    const publishOverview = useCallback(
        (graphToShow: TaskGraph): ScheduleOverview | null => {
            if (!withOverview) return null;
            const graph = overlayGraphDeletes(graphToShow, undoHiddenRef.current);
            const sprintByTaskId = buildSprintLookup(graph, useSM, projectId);
            const blockerMap = buildOpenBlockerCountByTask(graph);
            const next = computeOverview(graph, sprintByTaskId, blockerMap);
            setOverview({ ...next, burndown: burndownRef.current });
            return next;
        },
        [withOverview, useSM, projectId]
    );

    // A write that waited behind an Undo toast can read the graph after the dialog closed.
    const enabledRef = useRef(enabled);
    enabledRef.current = enabled;

    const refresh = useCallback(
        async (opts?: { fit?: boolean; layout?: boolean }): Promise<TaskGraph | null> => {
            setError(null);
            const graph =
                graphKind === "milestones"
                    ? await loadMilestoneGraph(myself, projectId, accessToken)
                    : await loadTaskGraph(myself, projectId, rootTaskId, accessToken, scope);
            if (!graph) {
                setError(t.tasks.diagram.errors.load);
                setLoading(false);
                return null;
            }
            // Closed: hand the graph to the caller and keep nothing for the next open.
            if (!enabledRef.current) return graph;
            commitGraph(graph);
            // Drawn, but some dependency lines could not be loaded (MIP-1416): say so
            // rather than show those cards as unconnected.
            if (graph.dependenciesIncomplete) {
                setError(t.tasks.diagram.errors.dependenciesPartial);
            }
            if (withOverview) {
                // The cheap derivations first so the chip and counts paint at once; the
                // burndown (a separate request) is patched in when it lands.
                burndownRef.current = null;
                const next = publishOverview(graph);
                if (next) {
                    // A milestone graph holds milestones, not the tasks a burndown counts.
                    const window =
                        next.health && graph.kind !== "milestones"
                            ? next.sprint
                                ? { start: next.sprint.startDate, end: next.sprint.endDate }
                                : next.spanStart && next.spanEnd
                                  ? { start: next.spanStart, end: next.spanEnd }
                                  : null
                            : null;
                    if (window) {
                        const taskIds = graph.tasks
                            .map((task) => (task.id == null ? null : Number(task.id)))
                            .filter((n): n is number => n != null);
                        void loadMilestoneBurndown(
                            taskIds,
                            window.start,
                            window.end,
                            accessToken
                        ).then((burndown) => {
                            if (burndown != null) {
                                burndownRef.current = burndown;
                                publishOverview(graphRef.current ?? graph);
                            }
                        });
                    }
                }
            }
            if (opts?.layout !== false) requestLayout(opts?.fit === true);
            return graph;
        },
        [
            myself,
            projectId,
            rootTaskId,
            scope,
            graphKind,
            accessToken,
            withOverview,
            publishOverview,
            commitGraph,
            requestLayout,
            t.tasks.diagram.errors.load,
            t.tasks.diagram.errors.dependenciesPartial,
        ]
    );

    // Initial load (and a new anchor or project).
    useEffect(() => {
        if (!enabled) return;
        let cancelled = false;
        setLoading(true);
        (async () => {
            const graph = await refresh({ layout: false });
            if (cancelled) return;
            if (graph) requestLayout(true);
            setLoading(false);
        })();
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rootTaskId, projectId, enabled]);

    // Closed: forget the graph, so the next open starts from nothing like a fresh mount.
    useEffect(() => {
        if (enabled) return;
        graphRef.current = null;
        newTaskIdsRef.current = new Set();
        setLoadedGraph(null);
        setLoading(true);
    }, [enabled]);

    // A delete starts (the card leaves), is undone or fails (it comes back), or is committed
    // (the graph already says Deleted): the overview and the layout follow, the camera stays.
    const pendingDeletes = pendingDeleteSignature(undoHidden);
    useEffect(() => {
        if (!graphRef.current) return;
        requestLayout(false);
        publishOverview(graphRef.current);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pendingDeletes]);

    // Keep the graph fresh while the URL-link overlay is open on top of it: edits made in that
    // modal emit "update", its quick-add emits "children". "comment" changes nothing a card
    // renders. Our own writes emit nothing, so this never re-enters off them.
    useEffect(() => {
        if (!enabled) return;
        return onTaskTouched(({ taskId, kind }) => {
            if (kind === "comment") return;
            const inGraph =
                (graphRef.current?.tasks.some((row) => Number(row.id) === taskId) ||
                    [...(graphRef.current?.milestoneWork?.tasksByMilestone.values() ?? [])].some(
                        (tasks) => tasks.some((row) => Number(row.id) === taskId)
                    )) ??
                false;
            if (!inGraph) return;
            void refresh({ fit: false });
        });
    }, [enabled, refresh]);

    // What was opened from here may have changed a date, a status or a link (MIP-3180): read
    // the graph again when its modal closes. A link added there announces nothing else.
    const reloadOnCloseRef = useRef(false);
    useEffect(() => {
        if (!enabled) return;
        return onUrlLinkModalClosed(() => {
            if (!reloadOnCloseRef.current) return;
            reloadOnCloseRef.current = false;
            void refresh({ fit: false });
        });
    }, [enabled, refresh]);

    // Resolves true once the change is saved and mirrored into the caches, false when the
    // server refused it (the error is already set). `failureText` is what the banner says when
    // the server gave no reason of its own.
    const changeTask = useCallback(
        async (
            taskId: number,
            patch: EditableFields,
            failureText: string = t.tasks.diagram.errors.update
        ): Promise<boolean> => {
            // A milestone's status lives on the milestone's own record (the task row follows it),
            // so in a milestone graph the pick goes where the milestone preview sends it
            // (MIP-3035). Everything else a card edits is the task row's.
            const row = graphRef.current?.tasks.find((r) => Number(r.id) === taskId);
            const milestoneId = milestoneStatusTarget(graphKind, row, patch);
            let res: { ok: boolean; error?: string };
            if (milestoneId != null) {
                const updated = useSM
                    ? await useSM.updateExistingMilestone(
                          { milestoneId, ...milestoneStatusInput(patch) },
                          projectId
                      )
                    : null;
                res = { ok: updated != null };
            } else if (milestoneDateTarget(row, patch) != null) {
                const input = {
                    milestoneId: milestoneDateTarget(row, patch)!,
                    ...(patch.dueDate !== undefined ? { dueDate: patch.dueDate } : {}),
                    ...(patch.startDate !== undefined ? { startDate: patch.startDate } : {}),
                };
                // Some openers of the graph have no milestone state: the write is the same.
                const updated = useSM
                    ? await useSM.updateExistingMilestone(input, projectId)
                    : (await updateMilestone(input, accessToken))?.milestone;
                res = { ok: updated != null };
            } else {
                res = await patchTaskFields(taskId, taskPatchOf(patch), accessToken);
            }
            if (!res.ok) {
                setError(res.error ?? failureText);
                return false;
            }
            const buildMergedTask = (prev: TaskTableProps): TaskTableProps =>
                applyTaskEdit(prev, patch);

            // Patch the cached graph. It is the snapshot every re-layout rebuilds from and the
            // one addSubtask / deleteTask splice into: left stale, creating a sub-task right
            // after an inline edit would re-assemble from the old row and revert the edit on
            // screen. No re-layout: the card itself is patched by the canvas.
            if (graphRef.current) {
                commitGraph({
                    ...graphRef.current,
                    tasks: graphRef.current.tasks.map((r) =>
                        Number(r.id) === taskId ? buildMergedTask(r) : r
                    ),
                });
                // The header pill counts from this graph (MIP-3123): a status edit moves it.
                publishOverview(graphRef.current);
            }

            // Mirror into useTM.allTasks (the project table / sidebar) and the IDB cache (it
            // survives a page refresh), so closing the modal shows no stale row.
            let mergedForCache: TaskTableProps | null = null;
            useTM.setAllTasks((prev) =>
                prev.map((r) => {
                    if (r.id !== String(taskId)) return r;
                    const merged = buildMergedTask(r);
                    mergedForCache = merged;
                    return merged;
                })
            );
            // The row was not in allTasks (the diagram opened before the project list loaded):
            // mint one for IDB from the graph's snapshot.
            if (mergedForCache == null) {
                const fromGraph = graphRef.current?.tasks.find((r) => Number(r.id) === taskId);
                if (fromGraph) mergedForCache = buildMergedTask(fromGraph);
            }
            if (mergedForCache) {
                void addTask(mergedForCache);
            }

            // `loadSpecificTask` returns the cached TaskProps when present: without this the
            // next preview-open would replay the pre-edit values.
            void invalidateCachedFullTask(taskId);
            // And stop sharing a `getTask` that is already running: the reload below must start
            // its own, not join a pre-edit one.
            forgetInFlightTask(taskId);

            // The edited task IS the open preview: re-fetch so the pane updates at once.
            if (useTM.currentPreviewTaskId === taskId) {
                void useTM.loadUpdatedTask(projectId);
            }
            return true;
        },
        [
            accessToken,
            projectId,
            useTM,
            useSM,
            graphKind,
            commitGraph,
            publishOverview,
            t.tasks.diagram.errors.update,
        ]
    );

    const addSubtask = useCallback(
        async (parentTaskId: number) => {
            // A milestone's child is "a task in this milestone" to the user, a task's child is a
            // sub-task. Look the parent up in the last-loaded graph rather than re-querying.
            const parent = graphRef.current?.tasks.find((r) => Number(r.id) === parentTaskId);
            const defaultTitle =
                parent?.isMilestone === true
                    ? t.tasks.diagram.newTask
                    : t.tasks.diagram.newSubTask;
            const res = await createDiagramSubtask(
                myself,
                projectId,
                parentTaskId,
                accessToken,
                defaultTitle
            );
            if (!res.ok) {
                setError(res.error);
                return;
            }

            // Flag the new task before the layout, so the first render of its card already
            // carries the "newly created" accent.
            newTaskIdsRef.current.add(res.taskId);

            // Optimistic insert instead of a full reload (two extra round-trips): a brand-new
            // leaf is fully known (id, display id, title, Open, owner, parent edge, and the
            // parent's milestone/sprint chain, which the server applies the same way). No
            // background reload either: it would clobber an inline rename that races it.
            const current = graphRef.current;
            if (current && parent) {
                const now = new Date().toISOString();
                const optimistic: TaskTableProps = {
                    id: String(res.taskId),
                    displayId: res.displayId,
                    title: defaultTitle,
                    priority: null,
                    effortLevel: null,
                    createdDate: now,
                    updatedAt: now,
                    dueDate: null,
                    startDate: null,
                    daysLeft: null,
                    status: "Open",
                    assigneeId: myself.userId,
                    assigneeEmail: myself.userEmail ?? null,
                    assigneeName: myself.userName ?? null,
                    assigneeImgPath: null,
                    parentTaskId: String(parentTaskId),
                    // Not used for rendering (the diagram resolves the root by walking parents
                    // in `loadTaskGraph`), but kept sane for any downstream reader.
                    rootTaskId:
                        parent.rootTaskId ?? (parent.id != null ? Number(parent.id) : null),
                    threadId: null,
                    tags: [],
                    concatTags: null,
                    teamId: myself.teamId ?? null,
                    projectId,
                    isMilestone: false,
                    milestoneId: parent.milestoneId ?? null,
                    sprintId: parent.sprintId ?? null,
                };
                commitGraph({ ...current, tasks: [...current.tasks, optimistic] });
                requestLayout(false);
                // The header pill counts from this graph (MIP-3123): the new task moves it.
                publishOverview(graphRef.current ?? current);
            } else {
                // No cached graph or parent to splice into: reload, still without re-fitting.
                await refresh({ fit: false });
            }
            void useTM.loadUpdatedTask(projectId);
        },
        [
            myself,
            projectId,
            accessToken,
            useTM,
            refresh,
            commitGraph,
            requestLayout,
            publishOverview,
            t,
        ]
    );

    // A link between two tasks, saved as the task preview saves one (MIP-3148). The server
    // may flip the waiting task to or from Blocked: the statuses and the graph are read again.
    const afterLinkChange = useCallback(
        async (taskIds: number[]) => {
            const rows = graphRef.current?.tasks ?? [];
            const ghosts = graphRef.current?.externalTasks ?? [];
            try {
                await useTM.refreshTaskStatuses(
                    taskIds.map((taskId) => {
                        const row = [...rows, ...ghosts].find((r) => Number(r.id) === taskId);
                        return { taskId, projectId: row?.projectId ?? projectId };
                    })
                );
            } catch {
                // The link is saved: a status that could not be read again must not lose its Undo.
            }
            await refresh({ fit: false });
            void useTM.loadUpdatedTask(projectId);
        },
        [useTM, projectId, refresh]
    );

    const addLink = useCallback(
        async (blockerTaskId: number, blockedTaskId: number): Promise<number | null> => {
            const res = await useTM.addTaskDependency({
                blockerTaskId,
                blockedTaskId,
                focusedTaskId: blockedTaskId,
            });
            if (!res.ok) {
                setError(res.error);
                return null;
            }
            await afterLinkChange([blockerTaskId, blockedTaskId]);
            return res.ref.dependencyId;
        },
        [useTM, afterLinkChange]
    );

    const removeLink = useCallback(
        async (dependencyId: number, blockedTaskId: number): Promise<boolean> => {
            const edge = graphRef.current?.dependencyEdges.find(
                (e) => e.dependencyId === dependencyId
            );
            if (!(await useTM.removeTaskDependency(dependencyId, blockedTaskId))) {
                setError(t.tasks.diagram.errors.update);
                return false;
            }
            await afterLinkChange(
                edge ? [edge.blockerTaskId, edge.blockedTaskId] : [blockedTaskId]
            );
            return true;
        },
        [useTM, afterLinkChange, t.tasks.diagram.errors.update]
    );

    // Delete a card (its status menu's "Deleted"): hidden behind an Undo toast, written when the
    // toast is gone (MIP-1303), the same as in the table and the preview. The card leaves the
    // canvas at once because the overlay shows a pending task as Deleted; Undo, or a refused
    // write, brings it back. The write is a soft delete (MIP-1302).
    const runDeleteTask = useDeleteTask({ useTM, useSM });
    const deleteTask = useCallback(
        (taskId: number) => {
            const row = graphRef.current?.tasks.find((r) => Number(r.id) === taskId);
            runDeleteTask(
                {
                    id: taskId,
                    projectId,
                    isMilestone: row?.isMilestone === true,
                    milestoneId: row?.milestoneId,
                },
                {
                    onCommitted: () => {
                        // The graph is the snapshot every re-layout rebuilds from: it must say
                        // Deleted before the overlay lets go of the task.
                        if (!graphRef.current) return;
                        commitGraph({
                            ...graphRef.current,
                            tasks: graphRef.current.tasks.map((r) =>
                                Number(r.id) === taskId ? { ...r, status: "Deleted" } : r
                            ),
                        });
                    },
                }
            );
        },
        [runDeleteTask, projectId, commitGraph]
    );

    const openPreview = useCallback(
        (taskId: number) => {
            // Preferred: open the task/milestone in the global URL-link modal, stacked ABOVE this
            // diagram's dialog, which stays open behind it. The modal views hydrate themselves
            // from the ids in the URL, so a ghost (external) node just carries its own projectId.
            const internal = graphRef.current?.tasks.find((r) => Number(r.id) === taskId);
            const ghost = graphRef.current?.externalTasks.find((r) => Number(r.id) === taskId);
            if (urlLinkModal && (internal || ghost)) {
                const targetProjectId =
                    ghost && ghost.projectId != null ? ghost.projectId : projectId;
                // Milestone-backing nodes open the milestone view; everything else the task view.
                const href =
                    internal?.isMilestone === true &&
                    internal.milestoneId != null &&
                    // The phone app shows a milestone as its task (MIP-3500).
                    !inWebPart()
                        ? `/workspace/tasks/project/${targetProjectId}/milestone/${internal.milestoneId}`
                        : `/workspace/tasks/project/${targetProjectId}/task/${taskId}`;
                reloadOnCloseRef.current = true;
                (urlLinkModal.openOverByHref ?? urlLinkModal.openModalByHref)(href, {
                    zIndex: Math.max(URL_LINK_MODAL_DEFAULT_Z, diagramZIndex + DIAGRAM_LIFT),
                });
                return;
            }

            // Fallback (no UrlLinkModal provider): switch project for a ghost, open the preview
            // pane, and close the diagram so the pane is visible.
            if (ghost && ghost.projectId != null && ghost.projectId !== projectId) {
                const projectName = (ghost as { projectName?: string | null }).projectName ?? "";
                usePM.setCurrentProject({
                    projectId: ghost.projectId,
                    projectName,
                    projectTags: [],
                });
            }
            useTM.setCurrentPreviewTaskId(taskId);
            onCloseModal();
        },
        [urlLinkModal, useTM, usePM, onCloseModal, projectId, diagramZIndex]
    );

    const graph = useMemo(
        () => (loadedGraph ? overlayGraphDeletes(loadedGraph, undoHidden) : null),
        [loadedGraph, undoHidden]
    );

    return {
        graph,
        loading,
        error,
        setError,
        overview,
        refresh,
        changeTask,
        addSubtask,
        addLink,
        removeLink,
        deleteTask,
        openPreview,
        getGraph,
        layoutRequest,
        newTaskIdsRef,
    };
};
