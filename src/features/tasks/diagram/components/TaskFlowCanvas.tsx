import { withTasks } from "../../../../i18n/sections/tasks";

import "@xyflow/react/dist/style.css";

import {
    useCallback,
    useEffect,
    useId,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type FocusEvent as ReactFocusEvent,
    type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { Alert, Box, IconButton, Stack } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import { visuallyHidden } from "@mui/utils";
import {
    addEdge,
    applyEdgeChanges,
    applyNodeChanges,
    Background,
    BackgroundVariant,
    Connection,
    Controls,
    Edge,
    EdgeChange,
    getNodesBounds,
    MiniMap,
    Node,
    NodeChange,
    ReactFlow,
    ReactFlowProvider,
    reconnectEdge,
    useConnection,
    useNodesInitialized,
    useReactFlow,
    useStoreApi,
} from "@xyflow/react";

import { Spinner } from "../../../../components/ui/feedback/Skeleton";
import { useAuth } from "../../../../context/authState";
import { useIsMobile } from "../../../../hooks/common/useIsMobile";
import { ProjectManagementState } from "../../../../hooks/common/useProjectManagement";
import { useUndoHidden } from "../../../../hooks/common/useUndoableAction";
import { SprintMilestoneManagementState } from "../../../../hooks/tasks/useSprintMilestoneManagement";
import { TaskManagementState } from "../../../../hooks/tasks/useTaskManagement";
import { fmt, useTranslation } from "../../../../i18n";
import { trackPending } from "../../../../services/pending/pendingStore";
import { useColorTheme } from "../../../../theme/colorThemeState";
import { purplePalette } from "../../../../theme/purplePalette";
import { g } from "../../../../theme/tokens";
import { UserProps } from "../../../../types/admin";
import { createTaskDependency } from "../../services/createTaskDependency";
import { deleteTaskDependency } from "../../services/deleteTaskDependency";
import { overlayGraphDeletes } from "../../utils/pendingTaskDelete";
import { taskMetaLabel } from "../../utils/taskMeta";
import { useDiagramZIndex } from "../diagramZIndex";
import { useHoverLineage } from "../hooks/useHoverLineage";
import { useLineRemoval } from "../hooks/useLineRemoval";
import { useTaskGraphData, type TaskGraphData } from "../hooks/useTaskGraphData";
import { patchTaskFields } from "../services/patchTaskFields";
import {
    DependencyEdgeData,
    EditableFields,
    isDependencyHandle,
    isStructureHandle,
    ScheduleOverview,
    StructureEdgeData,
    TaskGraph,
    TaskGraphKind,
    TaskGraphScope,
    TaskNodeData,
} from "../types";
import { canvasReturnPlan, type CanvasStamp } from "../utils/canvasStamp";
import {
    cardGeometryOf,
    isCardArrowKey,
    isCardLinkKey,
    linkedCardInDirection,
    nextCardLink,
} from "../utils/cardKeyboard";
import { FIT_PADDING, planInitialViewport } from "../utils/initialViewport";
import { keepUnchanged } from "../utils/keepUnchanged";
import { BAND_LABEL_NODE_TYPE, layoutDiagramGraph } from "../utils/layoutDiagramGraph";
import { activeWorkRank, rowColumnsFor } from "../utils/layoutOptions";
import {
    applyLineage,
    connectedTaskIds,
    LIT_CARD_Z,
    LIT_CLASS,
    parentMapOf,
} from "../utils/lineage";
import { markPickedLine, PICKED_END_CLASS, PICKED_LINE_CLASS } from "../utils/pickedLine";
import { lockReadOnlyLines } from "../utils/readOnlyLines";
import { listenForTouchLineMove } from "../utils/touchLineMove";
import { BandLabelNode } from "./BandLabelNode";
import { DependencyEdge } from "./DependencyEdge";
import { DiagramLegend } from "./DiagramLegend";
import { LineageVeil } from "./LineageVeil";
import { MilestoneNodeCard } from "./MilestoneNodeCard";
import { ParentChildEdge } from "./ParentChildEdge";
import {
    applyTaskEdit,
    buildNodesAndEdges,
    buildOpenBlockerCountByTask,
    buildSprintLookup,
    nameEdges,
} from "./taskFlowCanvasHelpers";
import { TaskNodeCard } from "./TaskNodeCard";

type Props = {
    myself: UserProps;
    /**
     * Anchor: any task in the tree to draw. `loadTaskGraph` resolves the
     * chain top above it, and everything downstream ("is root", the
     * rollups) reads that resolved id off the graph rather than this prop.
     */
    rootTaskId: number;
    /** "tree" (default) draws the anchor's whole hierarchy from the milestone down;
     *  "task" draws only the anchor and its subtasks. */
    scope?: TaskGraphScope;
    /** `milestones`: every milestone of the project, with the dependencies between them, and no
     *  root (MIP-3035). Default `tasks`: one milestone's tree. */
    graphKind?: TaskGraphKind;
    projectId: number;
    useTM: TaskManagementState;
    /** Needed for cross-project navigation when the user clicks a
     *  ghost (external) node in another project. */
    usePM: ProjectManagementState;
    /** Optional. When provided, the canvas looks up sprint info per
     *  milestone-backing-task and surfaces it on the milestone card +
     *  the modal header overview. */
    useSM?: SprintMilestoneManagementState;
    /** Published after every graph load so the modal header can
     *  render its "Schedule overview" pill. */
    onOverviewChange?: (overview: ScheduleOverview) => void;
    onCloseModal: () => void;
    /** When true, the canvas drops every Closed task (except the root,
     *  which stays so the focal point doesn't vanish) and any edge
     *  touching one. Layout re-runs automatically when this flips. */
    hideClosed: boolean;
    /** Optional. When set, task nodes whose `assigneeId` matches get a
     *  distinct focus color so the viewer can spot their own tasks in the
     *  tree. Opt-in — only the dashboard's "Assigned Milestones" section
     *  passes it; every other diagram surface leaves nodes un-highlighted. */
    highlightAssigneeId?: number | string | null;
};

// Stable node/edge type registries. Defined at module scope so React
// Flow doesn't re-register on every render (which it warns about).
/** For a write whose refusal the canvas words itself: no second, generic toast. */
const OWN_ERROR = { suppressErrorToast: true } as const;

const nodeTypes = {
    task: TaskNodeCard,
    milestone: MilestoneNodeCard,
    [BAND_LABEL_NODE_TYPE]: BandLabelNode,
};

const edgeTypes = {
    structure: ParentChildEdge,
    dependency: DependencyEdge,
};

type ViewProps = {
    /** The graph's data and edits (`useTaskGraphData`), loaded and kept by the host. */
    data: TaskGraphData;
    graphKind?: TaskGraphKind;
    projectId: number;
    useTM: TaskManagementState;
    usePM: ProjectManagementState;
    useSM?: SprintMilestoneManagementState;
    hideClosed: boolean;
    highlightAssigneeId?: number | string | null;
    /** False while the host keeps the canvas mounted under another view (MIP-3164): it draws
     *  and frames nothing then, and catches up when it is shown again. Default true. */
    active?: boolean;
};

const CanvasInner = ({
    data,
    graphKind = "tasks",
    projectId,
    useTM,
    usePM,
    useSM,
    hideClosed,
    highlightAssigneeId,
    active = true,
}: ViewProps) => {
    const { accessToken } = useAuth();
    const { mode } = useColorScheme();
    const { t } = useTranslation(withTasks);
    const isDark = mode === "dark";
    const isMobile = useIsMobile();
    const P = isDark ? purplePalette.dark : purplePalette.light;
    // React Flow's Background and MiniMap write their `color` / `nodeColor`
    // straight into SVG presentation attributes, which never resolve a
    // `var()`. These two need the theme's RAW values — the documented
    // exception to going through `purplePalette`.
    const { raw: rawTheme } = useColorTheme();
    const rawAccent = isDark ? rawTheme.dark.accent : rawTheme.light.accent;
    const { fitView, setViewport, getNodes, getNode, deleteElements, getEdges } = useReactFlow();
    const flowStore = useStoreApi();
    // True once React Flow has measured every node (real dimensions). We
    // gate viewport fitting on this — see `pendingFitRef` and the fit
    // effect below for why fitting before measurement corrupts the view.
    const nodesInitialized = useNodesInitialized();
    const [nodes, setNodes] = useState<Node[]>([]);
    const [edges, setEdges] = useState<Edge[]>([]);
    // The card under the pointer (MIP-1278): its parents and children light up
    // and the rest of the graph dims. Not part of `nodes`/`edges`, so a hover never
    // rewrites the stored graph; `drawn` below layers it on.
    const {
        litId,
        dimmed,
        enter: lightCard,
        leave: unlightCard,
        clear: clearLight,
    } = useHoverLineage();
    const { loading, error, setError, getGraph, refresh, layoutRequest, newTaskIdsRef } = data;

    // Tasks whose delete waits behind its Undo toast (MIP-1303). A ref, so the assembly below
    // keeps its identity (it is a dependency of the layout effects).
    const undoHidden = useUndoHidden();
    const undoHiddenRef = useRef(undoHidden);
    undoHiddenRef.current = undoHidden;

    // Set by `assembleAndLayout` when a fit is wanted (initial load /
    // hide-closed toggle, but NOT in-place edits). Consumed by the fit
    // effect below once the nodes are measured. Deferring like this is
    // what prevents the NaN-viewport bug — see that effect.
    const pendingFitRef = useRef(false);
    // How early each card comes among its siblings (active work first), fixed the first time the
    // card is laid out in this session: a status edit while the graph is open must not move cards.
    const orderRankRef = useRef<Map<number, number>>(new Map());
    // The first placement of the view is instant: nothing to animate from but the unplaced
    // canvas. Later ones (the hide-closed toggle) glide.
    const viewPlacedRef = useRef(false);
    // A second canvas can be open over a hidden one (a milestone from a project view), so
    // React Flow's element ids must differ.
    const flowId = useId();

    // What the cards were last built from, and what they would be built from now.
    const drawnRef = useRef<CanvasStamp | null>(null);
    const stampRef = useRef<Omit<CanvasStamp, "graph">>(null!);
    stampRef.current = {
        request: layoutRequest.id,
        hideClosed,
        previewTaskId: useTM.currentPreviewTaskId,
        highlightAssigneeId,
        // By content: a background reload hands over a new list of the same sprints.
        sprints: JSON.stringify(useSM?.projectSprints?.[projectId] ?? []),
        projectName: usePM.currentProject?.projectName,
        words: t,
    };

    // A card's edit: saved and mirrored into the caches by the data hook, then shown on the
    // card at once (the node, not a re-layout: an edit must not move cards).
    const handleChange = useCallback(
        async (taskId: number, patch: EditableFields, failureText?: string): Promise<boolean> => {
            const ok = await data.changeTask(taskId, patch, failureText);
            if (!ok) return false;
            setNodes((prev) =>
                prev.map((n) => {
                    if (n.id !== String(taskId)) return n;
                    const oldData = n.data as unknown as TaskNodeData;
                    return {
                        ...n,
                        data: {
                            ...oldData,
                            task: applyTaskEdit(oldData.task, patch),
                        } as unknown as Record<string, unknown>,
                    };
                })
            );
            return true;
        },
        [data.changeTask] // eslint-disable-line react-hooks/exhaustive-deps
    );
    const handleAddSubtask = data.addSubtask;
    const handleDelete = data.deleteTask;
    const handleOpenPreview = data.openPreview;

    // Wire handlers into a stable bag so `buildNodesAndEdges` doesn't
    // see a new object each render (would re-render every card).
    const handlerBagRef = useRef({
        onChange: handleChange,
        onAddSubtask: handleAddSubtask,
        onDelete: handleDelete,
        onOpenPreview: handleOpenPreview,
    });
    handlerBagRef.current = {
        onChange: handleChange,
        onAddSubtask: handleAddSubtask,
        onDelete: handleDelete,
        onOpenPreview: handleOpenPreview,
    };

    const assembleAndLayout = useCallback(
        // `fit` re-frames the whole graph (zoom + pan) after layout. It's
        // wanted on initial load and when the hide-closed toggle flips
        // (the visible set changes materially), but NOT on in-place
        // mutations (create / delete / re-parent / dependency edits, and
        // background task-touched refreshes) — re-fitting there yanks the
        // camera back to the whole tree and loses the user's zoom/pan,
        // which reads as the diagram "resetting" on every edit.
        (loadedGraph: TaskGraph, opts?: { fit?: boolean; keep?: boolean }) => {
            // A pending delete reads as Deleted here, whatever the loaded graph says: the
            // card is dropped from the canvas and nothing waits on it.
            const graph = overlayGraphDeletes(loadedGraph, undoHiddenRef.current);
            const sprintByTaskId = buildSprintLookup(graph, useSM, projectId);
            const blockerMap = buildOpenBlockerCountByTask(graph);
            // Diagram project name — every internal task in `graph.tasks`
            // is from `projectId` (loadProjectTasksFromApi is scoped to
            // it), so the canvas-level project name applies uniformly.
            // Ghosts get their own name from the dep-ref instead.
            const diagramProjectName =
                usePM.currentProject?.projectId === projectId
                    ? (usePM.currentProject.projectName ?? null)
                    : null;
            const { nodes: rawNodes, edges: builtEdges } = buildNodesAndEdges(
                graph,
                // Snapshot the preview-pane target at assemble time so
                // the "you are here" highlight lands on the right card.
                // Captured here (inside CanvasInner) because the module-
                // scope builder can't reach `useTM`.
                useTM.currentPreviewTaskId,
                sprintByTaskId,
                blockerMap,
                diagramProjectName,
                {
                    onChange: (id, patch) => handlerBagRef.current.onChange(id, patch),
                    onAddSubtask: (id) => handlerBagRef.current.onAddSubtask(id),
                    onDelete: (id) => handlerBagRef.current.onDelete(id),
                    onOpenPreview: (id) => handlerBagRef.current.onOpenPreview(id),
                },
                hideClosed,
                highlightAssigneeId ?? null,
                newTaskIdsRef.current,
                t.tasks.diagram.untitled
            );
            const rawEdges = lockReadOnlyLines(rawNodes, builtEdges, projectId);
            // Cards placed, and the parent-child lines to the later rows of a group routed
            // through the gaps between rows (MIP-1682).
            const rank = orderRankRef.current;
            for (const node of rawNodes) {
                const id = Number(node.id);
                const task = (node.data as TaskNodeData).task;
                if (!rank.has(id) && task) {
                    rank.set(id, activeWorkRank(task.status, task.priority));
                }
            }
            const laid = layoutDiagramGraph(rawNodes, rawEdges, {
                order: rank,
                freeRowColumns: rowColumnsFor(
                    flowStore.getState().width || window.innerWidth * 0.9
                ),
            });
            if (opts?.keep) {
                // The cards and lines that look the same stay as they are.
                setNodes((prev) => keepUnchanged(prev, laid.nodes));
                setEdges((prev) => keepUnchanged(prev, laid.edges));
            } else {
                setNodes(laid.nodes);
                setEdges(laid.edges);
            }
            drawnRef.current = { ...stampRef.current, graph: loadedGraph };
            // Don't fit here directly: on the first assemble (modal open)
            // the nodes we just set haven't been measured yet and the pane
            // can still be 0×0, so fitView() would derive the viewport from
            // an empty node set against a zero-sized pane (0/0 = NaN) and
            // leave a stuck NaN viewport. Flag the intent and let the fit
            // effect run it once the nodes are measured.
            if (opts?.fit !== false) {
                pendingFitRef.current = true;
            }
        },
        [
            useSM,
            projectId,
            usePM.currentProject,
            useTM.currentPreviewTaskId,
            hideClosed,
            highlightAssigneeId,
            t.tasks.diagram.untitled,
            flowStore,
            newTaskIdsRef,
        ]
    );

    // Perform a pending fit once React Flow has measured the nodes.
    // `fitView()` computes zoom from the bounds of the *measured* nodes:
    // with none measured the bounds collapse to 0×0, and if the pane is
    // also still unsized (true on the frame the diagram opens) the zoom is
    // 0/0 = NaN. That NaN viewport sticks and every subsequent render
    // paints the background dots, minimap and edges with NaN coordinates
    // (the "<circle> attribute cx: Expected length, NaN" console spam).
    // `nodesInitialized` guarantees a non-empty, finite fit bounds, so the
    // viewport is always finite. `nodes` is in the deps too so a re-layout
    // that only removes nodes (hide-closed) — which doesn't flip
    // `nodesInitialized` — still triggers the pending fit.
    useEffect(() => {
        if (active && pendingFitRef.current && nodesInitialized) {
            pendingFitRef.current = false;
            // MIP-1681: fit the whole graph only if it stays readable; a big graph opens at a
            // readable zoom on the card the person came from (see `planInitialViewport`).
            const current = getNodes();
            const { width, height, minZoom, maxZoom } = flowStore.getState();
            const lit = (pick: "isCurrentPreview" | "isRoot") =>
                current.find((n) => (n.data as Record<string, unknown>)?.[pick] === true);
            const focusNode = lit("isCurrentPreview") ?? lit("isRoot");
            const plan =
                current.length > 0
                    ? planInitialViewport({
                          bounds: getNodesBounds(current),
                          pane: { width, height },
                          focus: focusNode ? getNodesBounds([focusNode]) : null,
                          focusAt: lit("isCurrentPreview") ? "center" : "top",
                          minZoom,
                          maxZoom,
                      })
                    : null;
            const duration = viewPlacedRef.current ? 300 : 0;
            viewPlacedRef.current = true;
            if (plan && plan.kind === "focus") {
                void setViewport({ x: plan.x, y: plan.y, zoom: plan.zoom }, { duration });
            } else {
                fitView({ padding: FIT_PADDING, duration });
            }
        }
    }, [active, nodesInitialized, nodes, fitView, setViewport, getNodes, flowStore]);

    // Re-run layout when the hide-closed toggle flips so closed nodes
    // (and their edges) disappear / reappear in place without waiting
    // for the next graph refresh. If nothing is loaded yet (initial load
    // still in flight) the layout request of that load handles it.
    // Not on mount, where the layout request draws: a second build there renders every card
    // twice (MIP-3181). Cards that stay are kept, so only what appears is rendered.
    const laidHideClosedRef = useRef(hideClosed);
    useEffect(() => {
        if (laidHideClosedRef.current === hideClosed) return;
        laidHideClosedRef.current = hideClosed;
        const loaded = getGraph();
        if (loaded && active) assembleAndLayout(loaded, { keep: true });
        // `assembleAndLayout` already includes `hideClosed` in its
        // deps, so this effect would fire on `assembleAndLayout`
        // identity change too. Listing `hideClosed` explicitly keeps
        // the intent visible at the call site.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hideClosed]);

    // The data asks for a layout: the first load (fit), an add, a delete starting or ending,
    // a refresh (no fit: re-framing there yanks the camera back and reads as the diagram
    // "resetting"). Before paint, so the spinner never gives way to an empty canvas.
    useLayoutEffect(() => {
        if (layoutRequest.id === 0 || !active) return;
        const loaded = getGraph();
        // This canvas's first drawing is always framed: it can mount after the data moved on
        // (the dialog opened on another view), when the latest request asks for no fit.
        if (loaded) {
            assembleAndLayout(loaded, { fit: layoutRequest.fit || drawnRef.current === null });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [layoutRequest]);

    // Back from another view (MIP-3164): build the cards again only if something they show
    // changed meanwhile. Not on mount, where the two effects above draw.
    const wasActiveRef = useRef(active);
    useLayoutEffect(() => {
        const wasActive = wasActiveRef.current;
        wasActiveRef.current = active;
        if (!active) {
            clearLight();
            return;
        }
        if (wasActive) return;
        const loaded = getGraph();
        const plan = canvasReturnPlan(
            drawnRef.current,
            { ...stampRef.current, graph: loaded },
            layoutRequest.fit
        );
        if (!loaded || plan === "keep") return;
        // Framed at once, like a graph just opened: there is nothing on screen to glide from.
        if (plan === "fit") viewPlacedRef.current = false;
        // And sorted as one: a status changed in another view moves its card to its place.
        orderRankRef.current.clear();
        assembleAndLayout(loaded, { fit: plan === "fit", keep: true });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [active]);

    // MIP-1830: each card's accessible name and role, and React Flow's description of a
    // card (its default text talks about moving the card with arrows, which no longer
    // happens from the keyboard). The status is the word the card shows (MIP-1856: the same
    // label source as StatusLabel, not the raw enum).
    // A card or line handed back unchanged keeps its named copy too, so React Flow skips it.
    const namedCopies = useMemo(
        () => ({ words: t, cards: new WeakMap<Node, Node>(), edges: new WeakMap<Edge, Edge>() }),
        [t]
    );
    const cardNodes = useMemo(
        () =>
            nodes.map((n) => {
                // MIP-1925: band caption nodes carry no task; leave them as they are.
                const d = n.data as unknown as TaskNodeData | undefined;
                if (n.type === BAND_LABEL_NODE_TYPE || !d?.task) return n;
                const known = namedCopies.cards.get(n);
                if (known) return known;
                const status = d.task.status ?? "";
                const card: Node = {
                    ...n,
                    // A named group, not a button: the card holds buttons, and a screen reader
                    // may not look inside a button. Enter and the arrow keys work as before.
                    ariaRole: "group",
                    // MIP-1928: React Flow sets aria-roledescription="node" on every card, so a
                    // screen reader said "node" (English) over the card's own role. domAttributes
                    // is spread last, so undefined removes it and the card's own role is read.
                    domAttributes: { "aria-roledescription": undefined },
                    ariaLabel: fmt(t.tasks.diagram.tooltips.cardAriaLabel, {
                        id: d.task.displayId ?? String(d.task.id),
                        title: d.task.title ?? "",
                        status: taskMetaLabel(status, t.tasks.filters) || status,
                    }),
                };
                namedCopies.cards.set(n, card);
                return card;
            }),
        [nodes, namedCopies, t]
    );
    const allNamedEdges = useMemo(() => {
        const words = {
            blocks: t.tasks.diagram.tooltips.dependencyBlocks,
            parentChild: t.tasks.diagram.tooltips.parentChild,
            blocksUnnamed: t.tasks.diagram.tooltips.dependencyDirection,
            parentChildUnnamed: t.tasks.diagram.legend.parentChild,
        };
        return edges.map((e) => {
            const known = namedCopies.edges.get(e);
            if (known) return known;
            const [edge] = nameEdges([e], words);
            namedCopies.edges.set(e, edge);
            return edge;
        });
    }, [edges, namedCopies, t]);
    // A line that did not go through: draw what the server has, then say why
    // (in that order, because `refresh` clears the message).
    const refused = useCallback(
        async (reason: string) => {
            await refresh({ fit: false });
            setError(reason);
            void useTM.loadUpdatedTask(projectId);
        },
        [refresh, setError, useTM, projectId]
    );

    // Removing a line waits behind an Undo toast (MIP-3190): it is off the canvas meanwhile.
    const { removedIds, removeLines, settle } = useLineRemoval({
        data,
        refused,
        onRemoved: (ids) => setEdges((prev) => prev.filter((e) => !ids.has(e.id))),
        reload: () => void useTM.loadUpdatedTask(projectId),
    });
    const namedEdges = useMemo(
        () =>
            removedIds.size === 0
                ? allNamedEdges
                : allNamedEdges.filter((e) => !removedIds.has(e.id)),
        [allNamedEdges, removedIds]
    );

    // Dragging a new line across other cards would flash the highlight at every card
    // it passes, so no card is lit while React Flow is drawing a connection (its own
    // state, so it can't be left stale by a drag that ends off the canvas).
    const connecting = useConnection((c) => c.inProgress);
    // MIP-3165: the line L has picked on the focused card, and its name for a screen reader.
    const [picked, setPicked] = useState<{ cardId: string; edgeId: string; name: string } | null>(
        null
    );
    /** Selects that line and no other (`null`: none), as a click on it would. */
    const selectLine = useCallback((edgeId: string | null) => {
        setEdges((prev) =>
            prev.map((e) =>
                !!e.selected === (e.id === edgeId) ? e : { ...e, selected: e.id === edgeId }
            )
        );
    }, []);
    const dropPick = useCallback(() => {
        setPicked(null);
        selectLine(null);
    }, [selectLine]);
    // A refresh can redraw the picked line unselected, and a click elsewhere deselects it:
    // the pick goes with it, so the spoken name and the next L start afresh.
    useEffect(() => {
        if (picked && !edges.some((e) => e.id === picked.edgeId && e.selected)) setPicked(null);
    }, [edges, picked]);
    // A picked line is let go with its card, so a later Delete cannot remove it unseen.
    const onCardBlur = useCallback(
        (event: ReactFocusEvent) => {
            if (picked && event.target.getAttribute("data-id") === picked.cardId) dropPick();
        },
        [picked, dropPick]
    );

    // The LAST step before React Flow, over the named cards and lines: a hover must hand it
    // the same object for every card it does not light, or all of them render (MIP-3177).
    const lit = useMemo(
        () => applyLineage(cardNodes, namedEdges, connecting ? null : litId),
        [cardNodes, namedEdges, litId, connecting]
    );
    // The picked line and the two cards it joins stand out; everything else keeps its object.
    const drawn = useMemo(
        () => (picked ? markPickedLine(lit, picked.edgeId) : lit),
        [lit, picked]
    );
    const cardAriaLabelConfig = useMemo(
        () => ({
            "node.a11yDescription.default": t.tasks.diagram.tooltips.cardAriaHint,
            "node.a11yDescription.keyboardDisabled": t.tasks.diagram.tooltips.cardAriaHint,
            "controls.ariaLabel": t.tasks.diagram.tooltips.canvasControls,
            "controls.zoomIn.ariaLabel": t.tasks.statusFlow.zoomIn,
            "controls.zoomOut.ariaLabel": t.tasks.statusFlow.zoomOut,
            "controls.fitView.ariaLabel": t.tasks.statusFlow.fit,
            "minimap.ariaLabel": t.tasks.diagram.tooltips.canvasMinimap,
        }),
        [t]
    );
    const parentOf = useMemo(() => parentMapOf(edges), [edges]);
    const onNodeMouseEnter = useCallback(
        (_: unknown, node: Node) => {
            const id = Number(node.id);
            // A card with no parent and no child has nothing to light.
            if (connectedTaskIds(id, parentOf).size > 0) lightCard(id);
            else unlightCard();
        },
        [parentOf, lightCard, unlightCard]
    );

    // React Flow events.
    const onNodesChange = useCallback(
        (changes: NodeChange[]) => setNodes((prev) => applyNodeChanges(changes, prev)),
        []
    );

    const onEdgesChange = useCallback(
        (changes: EdgeChange[]) => {
            // A removal is not applied here: the line is hidden while its Undo is offered, and
            // every other change (selection, position) flows through React Flow unchanged.
            const gone = new Set(changes.flatMap((c) => (c.type === "remove" ? [c.id] : [])));
            const rest = changes.filter((c) => c.type !== "remove");
            if (gone.size > 0) {
                removeLines(edges.filter((e) => gone.has(e.id)));
                // Not selected any more: brought back by Undo, a second Delete must not
                // remove it unseen.
                rest.push(
                    ...[...gone].map((id) => ({ id, type: "select" as const, selected: false }))
                );
            }
            setEdges((prev) => applyEdgeChanges(rest, prev));
        },
        [edges, removeLines]
    );

    // Backspace/Delete removes the selection. React Flow has ONE `deleteKeyCode` for
    // nodes and edges, and `onNodesChange` only mirrors a removal locally, so a deleted
    // card would vanish from the canvas while the task stayed on the server (MIP-1320).
    // Task deletion is the card's own confirmed soft delete, so the key may only remove
    // edges the user selected (those go through `onEdgesChange` to the server). The edges
    // React Flow adds because they touch a selected node are dropped too: deleting a
    // node must never unlink its neighbours.
    const onBeforeDelete = useCallback(
        async ({ edges: doomed }: { nodes: Node[]; edges: Edge[] }) => ({
            nodes: [] as Node[],
            edges: doomed.filter((e) => e.selected),
        }),
        []
    );

    // Backspace/Delete on a selected EDGE (MIP-1390). The graph lives in a modal, and the
    // modal frame stops key events at its own root so they never reach the page, which is
    // also where React Flow listens for `deleteKeyCode`: its own key handling never saw the
    // key, and an edge has no delete control of its own. So the canvas handles the key
    // itself, here, below the frame's fence, and React Flow's is switched off (one path,
    // never two). Only edges: a card is deleted from its own status menu (MIP-1303), which
    // `onBeforeDelete` above also enforces. Typing in a card's title or a date field is left
    // alone.
    const onCanvasKeyDown = useCallback(
        (event: ReactKeyboardEvent) => {
            if (event.key !== "Backspace" && event.key !== "Delete") return;
            if (event.defaultPrevented) return;
            const target = event.target as HTMLElement | null;
            if (target?.closest?.("input, textarea, select, [contenteditable='true']")) return;
            const selected = getEdges().filter(
                (edge) => edge.selected && edge.deletable !== false
            );
            if (selected.length === 0) return;
            event.preventDefault();
            setPicked(null);
            void deleteElements({ edges: selected });
        },
        [getEdges, deleteElements]
    );

    // MIP-1830 (decision note task:219, option A): the graph by keyboard. A card is one Tab
    // stop (React Flow's own node wrapper). Enter or Space opens its preview; an arrow key
    // moves focus to a linked card in that direction. Arrows never move a card here:
    // React Flow would, so the key is taken in the capture phase, before it reaches the
    // card. Mouse and touch dragging are untouched. Keys typed inside a card's own controls
    // (its target is not the card's wrapper) are left alone.
    const onCardKeyDownCapture = useCallback(
        (event: ReactKeyboardEvent) => {
            const card = event.target as HTMLElement;
            if (!card.classList?.contains("react-flow__node")) return;
            const id = card.getAttribute("data-id");
            if (id == null) return;
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                event.stopPropagation();
                const data = getNode(id)?.data as unknown as TaskNodeData | undefined;
                data?.onOpenPreview?.();
                return;
            }
            if (event.key === "Escape") {
                const held = getEdges().some((e) => e.id === picked?.edgeId && e.selected);
                if (picked?.cardId !== id || !held) return;
                // Only the pick: the dialog around the graph must not close with it.
                event.preventDefault();
                event.stopPropagation();
                dropPick();
                return;
            }
            if (isCardLinkKey(event)) {
                const next = nextCardLink(
                    id,
                    namedEdges,
                    picked?.cardId === id ? picked.edgeId : null
                );
                if (!next) return;
                event.preventDefault();
                event.stopPropagation();
                const name = `${next.link.ariaLabel ?? ""} (${next.at}/${next.of})`;
                setPicked({ cardId: id, edgeId: next.link.id, name });
                selectLine(next.link.id);
                return;
            }
            if (!isCardArrowKey(event.key)) return;
            event.preventDefault();
            event.stopPropagation();
            const links = getEdges().map((e) => ({ source: e.source, target: e.target }));
            const next = linkedCardInDirection(
                id,
                event.key,
                getNodes().map(cardGeometryOf),
                links
            );
            if (next == null) return;
            // Looked up in this canvas only: a hidden one underneath can hold the same card.
            card.closest(".react-flow")
                ?.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(next)}"]`)
                ?.focus();
        },
        [getNode, getNodes, getEdges, namedEdges, picked, selectLine, dropPick]
    );

    // New connection (drag from a handle to another node's handle).
    // Source handle disambiguates: structure (top/bottom) → parent-child,
    // dependency (left/right) → blocking edge.
    const onConnect = useCallback(
        async (connection: Connection) => {
            if (!connection.source || !connection.target) return;
            if (connection.source === connection.target) return;
            const sourceTaskId = Number(connection.source);
            const targetTaskId = Number(connection.target);
            await settle();

            if (
                isStructureHandle(connection.sourceHandle) ||
                isStructureHandle(connection.targetHandle)
            ) {
                // Source is parent, target is child.
                const res = await trackPending(
                    patchTaskFields(
                        targetTaskId,
                        { parent_task_id: sourceTaskId },
                        accessToken,
                        OWN_ERROR
                    )
                );
                if (!res.ok) return refused(res.error ?? t.tasks.diagram.errors.reparent);
            } else if (
                isDependencyHandle(connection.sourceHandle) ||
                isDependencyHandle(connection.targetHandle)
            ) {
                const res = await trackPending(
                    createTaskDependency(sourceTaskId, targetTaskId, accessToken, OWN_ERROR)
                );
                if (!res.ok) return refused(res.error);
            }
            await refresh({ fit: false });
            void useTM.loadUpdatedTask(projectId);
        },
        [accessToken, refresh, refused, settle, useTM, projectId, t.tasks.diagram.errors.reparent]
    );

    // Reconnect — user dragged an existing edge's endpoint elsewhere.
    const onReconnect = useCallback(
        async (oldEdge: Edge, newConnection: Connection) => {
            const data = oldEdge.data as unknown as
                | StructureEdgeData
                | DependencyEdgeData
                | undefined;
            if (!data || !newConnection.source || !newConnection.target) return;
            await settle();

            if (data.kind === "structure") {
                // Reconnecting a parent-child edge means re-parenting
                // the child. The child end (target of the original
                // edge) is fixed; the parent end (source) moves to
                // whichever node the user dropped on.
                const newParentId = Number(newConnection.source);
                const childId = data.childTaskId;
                if (newParentId === childId) return;
                const res = await patchTaskFields(
                    childId,
                    { parent_task_id: newParentId },
                    accessToken,
                    OWN_ERROR
                );
                if (!res.ok) return refused(res.error ?? t.tasks.diagram.errors.reparent);
            } else {
                // Moving a "waits on" line: a new link replaces the old one.
                const newSource = Number(newConnection.source);
                const newTarget = Number(newConnection.target);
                const { dependencyId, blockerTaskId, blockedTaskId } = data;
                if (newSource === newTarget) return;
                if (newSource === blockerTaskId && newTarget === blockedTaskId) return;
                const create = () =>
                    createTaskDependency(newSource, newTarget, accessToken, OWN_ERROR);
                const remove = () => deleteTaskDependency(dependencyId, accessToken, OWN_ERROR);

                if (newSource === blockedTaskId && newTarget === blockerTaskId) {
                    // Turned round: the server refuses it while the old link exists.
                    const removed = await remove();
                    if (!removed.ok)
                        return refused(removed.error ?? t.tasks.diagram.errors.update);
                    const res = await create();
                    if (!res.ok) {
                        const restored = await createTaskDependency(
                            blockerTaskId,
                            blockedTaskId,
                            accessToken,
                            OWN_ERROR
                        );
                        // Not restored: that reason matters more, the old link is not back.
                        return refused(restored.ok ? res.error : restored.error);
                    }
                } else {
                    // New link first, so a refused move leaves the old one saved (MIP-3161).
                    const res = await create();
                    if (!res.ok) return refused(res.error);
                    const removed = await remove();
                    if (!removed.ok)
                        return refused(removed.error ?? t.tasks.diagram.errors.update);
                }
            }
            // Optimistic local update so the edge doesn't flicker
            // while refresh is in flight.
            setEdges((prev) => reconnectEdge(oldEdge, newConnection, prev));
            await refresh({ fit: false });
            void useTM.loadUpdatedTask(projectId);
        },
        [accessToken, refresh, refused, settle, useTM, projectId, t.tasks.diagram.errors]
    );

    const onConnectFresh = useCallback(
        (connection: Connection) => {
            // A card's line back to itself saves nothing, so none is drawn.
            if (connection.source === connection.target) return;
            // Optimistically add the edge so the user sees the
            // connection while we're saving. Real edge data is
            // overwritten by the post-mutation refresh.
            setEdges((prev) => addEdge(connection, prev));
            void onConnect(connection);
        },
        [onConnect]
    );

    const canvasBackground = isDark
        ? "linear-gradient(180deg, rgba(var(--gp-dark-surface-b-rgb), 1) 0%, rgba(11,10,22,1) 100%)"
        : "linear-gradient(180deg, rgba(252,250,255,1) 0%, rgba(248,245,255,1) 100%)";
    // Its own identity must hold across a hover: the minimap redraws every card for a new one.
    const miniMapNodeColor = useCallback(
        (n: Node) => {
            // A caption over a band of outside tasks is no card.
            if (n.type === BAND_LABEL_NODE_TYPE) return "transparent";
            const d = n.data as unknown as TaskNodeData;
            if (d?.isExternal) return "#94a3b8";
            if (d?.isMilestone) return "#f97316";
            return rawAccent;
        },
        [rawAccent]
    );

    const containerSx = useMemo(
        () => ({
            flex: 1,
            position: "relative" as const,
            // Focusable only so the keyboard goes here on a click; no ring on the whole canvas.
            outline: "none",
            background: canvasBackground,
            // Never a fade of a card's fill or opacity here: the browser puts such a card, and
            // every card over it, in its own GPU layer (515 of them on a 500-task graph).
            "& .react-flow__node > [data-testid='task-card']": {
                transition: `border-color ${g.motion.fast} ${g.ease}`,
            },
            // The hovered card, its parents and its children (MIP-1278): above the veil, with
            // the accent ring. By class, so lighting a card does not render it again.
            [`& .react-flow__node.${LIT_CLASS}`]: {
                zIndex: `${LIT_CARD_Z} !important`,
                "& > [data-testid='task-card']:not([data-ghost])": {
                    borderColor: g.accent.solid,
                    background: g.surface.default,
                    boxShadow: `0 0 0 3px ${g.accent.border}`,
                },
            },
            "& .react-flow__attribution": { display: "none" },
            "& .react-flow__controls-button": {
                background: P.surfaceElevated,
                color: P.text,
                border: `1px solid ${P.border}`,
                "&:hover": { background: P.hoverBg },
            },
            // Touch (MIP-1319): zoom / fit are 44px buttons, and the stack moves to the top-left
            // corner: bottom-left it sat under the legend, which covers it on a phone.
            "@media (pointer: coarse)": {
                "& .react-flow__panel.react-flow__controls": { top: 0, bottom: "auto" },
                "& .react-flow__controls-button": { width: 44, height: 44 },
            },
            // MIP-3165: the line L picked, and the two cards it joins.
            [`& .react-flow__edge.${PICKED_LINE_CLASS} .react-flow__edge-path`]: {
                strokeWidth: "4px !important",
                opacity: "1 !important",
            },
            [`& .react-flow__node.${PICKED_END_CLASS} > [data-testid='task-card']`]: {
                boxShadow: `0 0 0 3px ${g.accent.solid}`,
            },
            // MIP-1830: the focused card's ring for keyboard users (React Flow draws none).
            // The class twice: React Flow's sheet removes outlines at the same specificity.
            "& .react-flow__node.react-flow__node:focus-visible": {
                outline: `2px solid ${rawAccent}`,
                outlineOffset: "3px",
                borderRadius: "10px",
            },
            "& .react-flow__minimap": {
                background: P.surface,
                border: `1px solid ${P.border}`,
                borderRadius: "8px",
            },
        }),
        [canvasBackground, P, rawAccent]
    );

    // A finger moves a line end too (MIP-3170).
    const canvasRef = useRef<HTMLDivElement>(null);
    useEffect(() => listenForTouchLineMove(canvasRef.current!), []);

    return (
        // Focusable, so a click on the canvas puts the keyboard here (Backspace/Delete).
        <Box
            ref={canvasRef}
            sx={containerSx}
            tabIndex={-1}
            onBlur={onCardBlur}
            onKeyDown={onCanvasKeyDown}
            onKeyDownCapture={onCardKeyDownCapture}
        >
            <Box role="status" sx={visuallyHidden}>
                {picked?.name}
            </Box>
            {loading && (
                <Stack
                    alignItems="center"
                    justifyContent="center"
                    sx={{
                        position: "absolute",
                        inset: 0,
                        zIndex: 5,
                        background: isDark ? "rgba(11,10,22,0.7)" : "rgba(248,245,255,0.7)",
                        backdropFilter: "blur(2px)",
                    }}
                >
                    <Spinner
                        size="lg"
                        caption={
                            graphKind === "milestones"
                                ? t.tasks.diagram.milestoneLoading
                                : t.tasks.diagram.loading
                        }
                        stacked
                    />
                </Stack>
            )}
            {error && (
                <Alert
                    color="danger"
                    size="sm"
                    variant="soft"
                    endDecorator={
                        <IconButton
                            color="danger"
                            size="sm"
                            variant="plain"
                            onClick={() => setError(null)}
                        >
                            <CloseRoundedIcon />
                        </IconButton>
                    }
                    sx={{
                        position: "absolute",
                        top: 12,
                        left: 12,
                        right: 12,
                        zIndex: 6,
                    }}
                >
                    {error}
                </Alert>
            )}
            <ReactFlow
                ariaLabelConfig={cardAriaLabelConfig}
                colorMode={isDark ? "dark" : "light"}
                defaultEdgeOptions={{ animated: false }}
                deleteKeyCode={null}
                edges={drawn.edges}
                // Not Tab stops (MIP-3165): L on a card picks a line.
                edgesFocusable={false}
                edgeTypes={edgeTypes}
                id={flowId}
                maxZoom={2}
                minZoom={0.25}
                nodes={drawn.nodes}
                nodeTypes={nodeTypes}
                proOptions={{ hideAttribution: true }}
                onBeforeDelete={onBeforeDelete}
                onConnect={onConnectFresh}
                onEdgesChange={onEdgesChange}
                onNodeMouseEnter={onNodeMouseEnter}
                onNodeMouseLeave={unlightCard}
                onNodesChange={onNodesChange}
                onReconnect={onReconnect}
            >
                <Background
                    color={`rgba(${rawTheme.brandRgb}, ${isDark ? 0.2 : 0.18})`}
                    gap={20}
                    size={1}
                    variant={BackgroundVariant.Dots}
                />
                <Controls showInteractive={false} />
                {/* A phone has no room for it: it lies over the cards (MIP-3174). */}
                {!isMobile && (
                    <MiniMap
                        nodeColor={miniMapNodeColor}
                        maskColor={
                            isDark
                                ? `rgba(${rawTheme.dark.surfaceBRgb}, 0.65)`
                                : `rgba(${rawTheme.light.surfaceCRgb}, 0.65)`
                        }
                        pannable
                        zoomable
                    />
                )}
                <LineageVeil
                    background={canvasBackground}
                    litCards={drawn.litCards}
                    on={dimmed && drawn.litCards > 0}
                />
                <DiagramLegend />
            </ReactFlow>
        </Box>
    );
};

/** The canvas for graph data a host already loaded (`useTaskGraphData`). */
export const TaskFlowCanvasView = (props: ViewProps) => (
    <ReactFlowProvider>
        <CanvasInner {...props} />
    </ReactFlowProvider>
);

/** The canvas with its own data: loads the graph itself and reports the header overview. */
export const TaskFlowCanvas = ({
    onOverviewChange,
    hideClosed,
    highlightAssigneeId,
    ...options
}: Props) => {
    const diagramZIndex = useDiagramZIndex();
    const data = useTaskGraphData({
        ...options,
        diagramZIndex,
        withOverview: onOverviewChange != null,
    });
    useEffect(() => {
        if (data.overview) onOverviewChange?.(data.overview);
    }, [data.overview, onOverviewChange]);
    return (
        <TaskFlowCanvasView
            data={data}
            graphKind={options.graphKind}
            hideClosed={hideClosed}
            highlightAssigneeId={highlightAssigneeId}
            projectId={options.projectId}
            usePM={options.usePM}
            useSM={options.useSM}
            useTM={options.useTM}
        />
    );
};
