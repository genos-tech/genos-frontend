/**
 * The read-only canvas of the status flow (MIP-2623): zoom, pan and fit, nothing else. The
 * boxes and the arrows' routes come ready from `layoutStatusFlow`; React Flow only draws them
 * and moves the view. Boxes and arrow labels are buttons, so the keyboard reaches both.
 */
import { withTasks } from "../../../i18n/sections/tasks";

import "@xyflow/react/dist/style.css";

import {
    createContext,
    memo,
    ReactElement,
    useCallback,
    useContext,
    useEffect,
    useId,
    useMemo,
} from "react";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import BoltRoundedIcon from "@mui/icons-material/BoltRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import FitScreenRoundedIcon from "@mui/icons-material/FitScreenRounded";
import FullscreenRoundedIcon from "@mui/icons-material/FullscreenRounded";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import RemoveRoundedIcon from "@mui/icons-material/RemoveRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import { Box, IconButton } from "@mui/joy";
import {
    BaseEdge,
    Edge,
    EdgeLabelRenderer,
    EdgeProps,
    Handle,
    Node,
    NodeProps,
    Panel,
    Position,
    ReactFlow,
    ReactFlowProvider,
    useReactFlow,
    useStore,
} from "@xyflow/react";

import { useTranslation } from "../../../i18n";
import { focusRing, g, type } from "../../../theme/tokens";
import { coarsePointer } from "../automation/helpers";
import { StatusLabel } from "../components/meta/StatusLabel";
import { rowColorCss } from "../utils/projectStatus";
import {
    edgeFaded,
    type FlowColumn,
    type StatusFlow,
    type StatusFlowEdge,
    type StatusFlowNode,
} from "./buildStatusFlow";
import { ExternalStatus } from "./ExternalStatus";
import { arrowColor, DIMMED, FADED, RULE_DASH } from "./flowStyles";
import type { Box as Box2, FlowLayout, PlacedEdge } from "./layoutStatusFlow";
import type { FlowText } from "./useFlowText";

export type FlowSelection = { kind: "edge" | "node"; id: string } | null;

export type StatusFlowCanvasProps = {
    flow: StatusFlow;
    layout: FlowLayout;
    text: FlowText;
    selection: FlowSelection;
    onSelect: (selection: FlowSelection) => void;
    /** Shows the button that opens the diagram over the whole screen. */
    onFullScreen?: () => void;
    /** On a phone an arrow's label is its icon alone. */
    compact?: boolean;
};

type CanvasState = Pick<StatusFlowCanvasProps, "text" | "onSelect" | "compact"> & {
    selection: FlowSelection;
    /** Null when nothing is selected: everything is drawn as it is. */
    lit: { nodes: Set<string>; edges: Set<string> } | null;
    markers: string;
};

const CanvasContext = createContext<CanvasState | null>(null);
const useCanvas = () => useContext(CanvasContext) as CanvasState;

const hidden = { opacity: 0, pointerEvents: "none" } as const;

/** React Flow draws an arrow only between handles; ours are never seen or used. */
const Handles = () => (
    <>
        <Handle isConnectable={false} position={Position.Left} style={hidden} type="target" />
        <Handle isConnectable={false} position={Position.Right} style={hidden} type="source" />
    </>
);

type BoxData = { node: StatusFlowNode };

const BoxNode = memo(({ data }: NodeProps<Node<BoxData>>) => {
    const { node } = data;
    const { t } = useTranslation(withTasks);
    const { text, selection, lit, onSelect } = useCanvas();
    const name = text.nodeName(node);
    const pressed = selection?.kind === "node" && selection.id === node.id;
    const off = node.kind === "status" && node.row.isArchived;
    const pseudo = node.kind === "newTask" || node.kind === "anyStatus";
    // Boxes of another project: dashed, like where a rule moves an item to.
    const outside = node.kind === "external" || node.kind === "incoming";
    const color = node.kind === "status" ? rowColorCss(node.row) : g.border.strong;
    const dim = lit ? !lit.nodes.has(node.id) : false;
    return (
        <>
            <Handles />
            <Box
                aria-pressed={pressed}
                className="nopan"
                component="button"
                data-flow-node={node.id}
                type="button"
                aria-label={t.tasks.statusFlow.statusDetails.replace(
                    "{name}",
                    off ? `${name} (${t.tasks.statusFlow.off})` : name
                )}
                sx={{
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 0.25,
                    px: 1,
                    font: "inherit",
                    ...type("body-sm"),
                    fontWeight: 600,
                    lineHeight: 1.2,
                    color: pseudo ? g.text.secondary : g.text.primary,
                    background: pseudo || outside ? g.bg.default : g.surface.raised,
                    border:
                        node.kind === "status"
                            ? `1.5px solid ${color}`
                            : pseudo
                              ? `1.5px dotted ${g.border.strong}`
                              : `1.5px dashed ${g.border.strong}`,
                    borderRadius: pseudo ? g.radius.full : g.radius.md,
                    boxShadow: pressed ? `0 0 0 3px ${g.accent.border}` : "none",
                    cursor: "pointer",
                    pointerEvents: "all",
                    opacity: dim ? DIMMED : off || (node.isolated && !pressed) ? FADED : 1,
                    "& [data-status-word]": {
                        color: g.text.primary,
                        fontWeight: 600,
                    },
                    "& > span": { maxWidth: "100%" },
                    "&:hover": { background: g.bg.subtle },
                    "&:focus:not(:focus-visible)": { outline: "none" },
                    "&:focus-visible": focusRing,
                }}
                onClick={() => onSelect(pressed ? null : { kind: "node", id: node.id })}
            >
                {node.kind === "status" ? (
                    <>
                        <StatusLabel row={node.row} status={node.row.category} />
                        {off && (
                            <Box
                                component="span"
                                sx={{ ...type("body-xs"), color: g.text.tertiary }}
                            >
                                {t.tasks.statusFlow.off}
                            </Box>
                        )}
                    </>
                ) : (
                    <>
                        {node.kind === "incoming" && (
                            <Box
                                component="span"
                                sx={{
                                    ...type("body-xs"),
                                    lineHeight: 1.2,
                                    color: g.text.tertiary,
                                    fontWeight: 400,
                                }}
                            >
                                {t.tasks.statusFlow.arrivesFromLabel}
                            </Box>
                        )}
                        <Box
                            component="bdi"
                            title={name}
                            sx={{
                                maxWidth: "100%",
                                // Room for descenders: the overflow is hidden.
                                lineHeight: node.kind === "incoming" ? 1.25 : 1.4,
                                // The small line above it must not squeeze it in the 48px box.
                                flexShrink: 0,
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                                ...(pseudo && { fontWeight: 400, fontStyle: "italic" }),
                            }}
                        >
                            {node.kind === "incoming" ? text.arrivesWho(node) : name}
                        </Box>
                    </>
                )}
                {node.kind === "external" && (
                    <Box
                        component="span"
                        sx={{
                            ...type("body-xs"),
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 0.5,
                            color: g.text.tertiary,
                            fontWeight: 400,
                        }}
                    >
                        <ExternalStatus node={node} />
                    </Box>
                )}
            </Box>
        </>
    );
});

type HeadData = { column: FlowColumn };

const HeadNode = memo(({ data }: NodeProps<Node<HeadData>>) => {
    const { t } = useTranslation(withTasks);
    return (
        <Box
            sx={{
                ...type("body-xs"),
                textAlign: "center",
                color: g.text.tertiary,
                fontWeight: 600,
                whiteSpace: "nowrap",
            }}
        >
            {t.tasks.statusFlow[data.column]}
        </Box>
    );
});

const WaitingNode = memo(() => {
    const { t } = useTranslation(withTasks);
    return (
        <Box
            sx={{
                width: "100%",
                height: "100%",
                background: g.bg.subtle,
                border: `1px solid ${g.border.subtle}`,
                borderRadius: g.radius.lg,
                ...type("body-xs"),
                color: g.text.tertiary,
                fontWeight: 600,
                textAlign: "end",
                px: 1,
                pt: 0.25,
            }}
        >
            {t.tasks.statusFlow.waiting}
        </Box>
    );
});

type ArrowData = { edge: StatusFlowEdge; placed: PlacedEdge };

const ArrowEdge = memo(({ id, data }: EdgeProps<Edge<ArrowData>>) => {
    const { t } = useTranslation(withTasks);
    const { text, selection, lit, onSelect, markers, compact } = useCanvas();
    const { edge, placed } = data as ArrowData;
    const parts = text.labelParts(edge);
    const color = arrowColor(edge.kind, parts.needsFix);
    const faded = edgeFaded(edge);
    const on = lit ? lit.edges.has(edge.id) : false;
    const opacity = lit && !on ? DIMMED : faded ? FADED : 1;
    const pressed = selection?.kind === "edge" && placed.bundle.includes(selection.id);
    const marker = parts.needsFix ? "fix" : edge.kind;
    const label = placed.label;
    return (
        <>
            <BaseEdge
                id={id}
                interactionWidth={16}
                markerEnd={`url(#${markers}-${marker})`}
                path={placed.path}
                style={{
                    stroke: color,
                    strokeWidth: on ? 2.5 : 1.5,
                    strokeDasharray: edge.kind === "rule" ? RULE_DASH : undefined,
                    opacity,
                    cursor: "pointer",
                }}
            />
            {label && (
                <EdgeLabelRenderer>
                    <Box
                        aria-label={text.arrowName(edge)}
                        aria-pressed={pressed}
                        className="nodrag nopan"
                        component="button"
                        data-flow-edge={edge.id}
                        title={text.arrowName(edge)}
                        type="button"
                        style={{
                            transform: `translate(-50%, -50%) translate(${label.x}px, ${label.y}px)`,
                        }}
                        sx={{
                            position: "absolute",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: "3px",
                            height: "1.375rem",
                            ...(compact
                                ? { width: label.width, p: 0 }
                                : { maxWidth: label.width, px: 1 }),
                            ...type("body-xs"),
                            fontFamily: g.font.body,
                            lineHeight: 1,
                            color: g.text.primary,
                            background: g.surface.raised,
                            border: `1px solid ${pressed ? color : g.border.default}`,
                            borderRadius: g.radius.full,
                            boxShadow: pressed ? `0 0 0 3px ${g.accent.border}` : "none",
                            cursor: "pointer",
                            pointerEvents: "all",
                            whiteSpace: "nowrap",
                            opacity,
                            "& svg": { fontSize: 13, flexShrink: 0, color },
                            "&:hover": { borderColor: color, opacity: 1 },
                            "&:focus:not(:focus-visible)": { outline: "none" },
                            "&:focus-visible": { ...focusRing, opacity: 1 },
                        }}
                        onClick={(e) => {
                            // The label's click would reach the arrow's and open it again.
                            e.stopPropagation();
                            onSelect(pressed ? null : { kind: "edge", id: edge.id });
                        }}
                    >
                        {parts.needsFix ? (
                            <ErrorOutlineRoundedIcon />
                        ) : edge.kind === "rule" ? (
                            <BoltRoundedIcon />
                        ) : (
                            // A desktop's label says what it is by its words and solid line.
                            compact && <PlayArrowRoundedIcon />
                        )}
                        {compact && parts.warned && (
                            <WarningAmberRoundedIcon sx={{ "&&": { color: g.warning.text } }} />
                        )}
                        {!compact && (
                            <>
                                <Box
                                    component="bdi"
                                    sx={{ overflow: "hidden", textOverflow: "ellipsis" }}
                                >
                                    {parts.title}
                                </Box>
                                {parts.extra && <span>{parts.extra}</span>}
                                {parts.needsFix && (
                                    <Box component="span" sx={{ fontWeight: 600 }}>
                                        {t.tasks.statusFlow.needsFix}
                                    </Box>
                                )}
                                {parts.warned && (
                                    <WarningAmberRoundedIcon
                                        sx={{ "&&": { color: g.warning.text } }}
                                    />
                                )}
                            </>
                        )}
                    </Box>
                </EdgeLabelRenderer>
            )}
        </>
    );
});

const nodeTypes = { box: BoxNode, head: HeadNode, waiting: WaitingNode };
const edgeTypes = { arrow: ArrowEdge };

const Markers = ({ id }: { id: string }) => (
    <svg aria-hidden="true" height="0" style={{ position: "absolute" }} width="0">
        <defs>
            {(["action", "rule", "fix"] as const).map((kind) => (
                <marker
                    key={kind}
                    id={`${id}-${kind}`}
                    markerHeight="9"
                    markerUnits="userSpaceOnUse"
                    markerWidth="9"
                    orient="auto-start-reverse"
                    refX="9"
                    refY="5"
                    viewBox="0 0 10 10"
                >
                    <path
                        d="M0,0 L10,5 L0,10 z"
                        style={{
                            fill: arrowColor(
                                kind === "action" ? "action" : "rule",
                                kind === "fix"
                            ),
                        }}
                    />
                </marker>
            ))}
        </defs>
    </svg>
);

/** Space kept around the drawing when it is fitted, and below it for the view buttons. */
const MARGIN = 10;
/** A touch screen's buttons are 44px targets. */
const BUTTONS = { mouse: 44, touch: 62 };

/** The view that shows all of `bounds` (arrows and labels too, which React Flow's own fit
 *  leaves out), never larger than life. */
const viewOf = (bounds: Box2, width: number, height: number, below: number) => {
    const zoom = Math.min(
        1,
        (width - MARGIN * 2) / Math.max(1, bounds.width),
        (height - MARGIN - below) / Math.max(1, bounds.height)
    );
    return {
        x: (width - bounds.width * zoom) / 2 - bounds.x * zoom,
        y: (height - below + MARGIN - bounds.height * zoom) / 2 - bounds.y * zoom,
        zoom,
    };
};

const useFit = ({ x, y, width: w, height: h }: Box2) => {
    const { setViewport } = useReactFlow();
    const width = useStore((s) => s.width);
    const height = useStore((s) => s.height);
    return useCallback(() => {
        if (!width || !height) return;
        const below = coarsePointer() ? BUTTONS.touch : BUTTONS.mouse;
        void setViewport(viewOf({ x, y, width: w, height: h }, width, height, below));
        // The numbers, not the object: a redraw of the same picture keeps the zoom and place.
    }, [x, y, w, h, width, height, setViewport]);
};

const ViewButtons = ({ bounds, onFullScreen }: { bounds: Box2; onFullScreen?: () => void }) => {
    const { t } = useTranslation(withTasks);
    const words = t.tasks.statusFlow;
    const { zoomIn, zoomOut } = useReactFlow();
    const fit = useFit(bounds);
    const button = (label: string, icon: ReactElement, onClick: () => void) => (
        <IconButton
            aria-label={label}
            color="neutral"
            size="sm"
            sx={{ "@media (pointer: coarse)": { minWidth: 44, minHeight: 44 } }}
            title={label}
            variant="plain"
            onClick={onClick}
        >
            {icon}
        </IconButton>
    );
    return (
        <Panel position="bottom-right" style={{ margin: 8 }}>
            <Box
                sx={{
                    display: "flex",
                    background: g.surface.raised,
                    border: `1px solid ${g.border.default}`,
                    borderRadius: g.radius.md,
                    boxShadow: g.shadow.sm,
                }}
            >
                {button(words.zoomOut, <RemoveRoundedIcon />, () => void zoomOut())}
                {button(words.zoomIn, <AddRoundedIcon />, () => void zoomIn())}
                {button(words.fit, <FitScreenRoundedIcon />, fit)}
                {onFullScreen && button(words.fullScreen, <FullscreenRoundedIcon />, onFullScreen)}
            </Box>
        </Panel>
    );
};

/** Fits when first drawn, and again when the canvas or the drawing changes size. */
const Refit = ({ bounds }: { bounds: Box2 }) => {
    const fit = useFit(bounds);
    useEffect(fit, [fit]);
    return null;
};

const Canvas = ({
    flow,
    layout,
    text,
    selection,
    onSelect,
    onFullScreen,
    compact,
}: StatusFlowCanvasProps) => {
    const { t } = useTranslation(withTasks);
    const markers = `flow${useId().replace(/\W/g, "")}`;

    const lit = useMemo(() => {
        if (!selection) return null;
        const edges = new Set<string>();
        const nodes = new Set<string>();
        if (selection.kind === "node") {
            nodes.add(selection.id);
            for (const e of flow.edges) {
                if (e.source === selection.id || e.target === selection.id) edges.add(e.id);
            }
        } else {
            const placed = layout.edges.find((e) => e.id === selection.id);
            for (const id of placed?.bundle ?? [selection.id]) edges.add(id);
        }
        for (const e of flow.edges) {
            if (!edges.has(e.id)) continue;
            nodes.add(e.source);
            nodes.add(e.target);
        }
        return { nodes, edges };
    }, [flow, layout, selection]);

    const nodes = useMemo((): Node[] => {
        const byId = new Map(flow.nodes.map((n) => [n.id, n]));
        const still = {
            draggable: false,
            selectable: false,
            connectable: false,
            focusable: false,
        };
        return [
            ...(layout.waiting
                ? [
                      {
                          ...still,
                          id: "waiting",
                          type: "waiting",
                          position: { x: layout.waiting.x, y: layout.waiting.y },
                          width: layout.waiting.width,
                          height: layout.waiting.height,
                          zIndex: -1,
                          data: {},
                      },
                  ]
                : []),
            ...layout.columns.map((c) => ({
                ...still,
                id: `head:${c.column}`,
                type: "head",
                position: { x: c.x, y: c.y },
                width: c.width,
                height: 18,
                data: { column: c.column },
            })),
            ...layout.nodes.map((n) => ({
                ...still,
                id: n.id,
                type: "box",
                position: { x: n.x, y: n.y },
                width: n.width,
                height: n.height,
                data: { node: byId.get(n.id) },
            })),
        ];
    }, [flow, layout]);

    const edges = useMemo((): Edge[] => {
        const placed = new Map(layout.edges.map((e) => [e.id, e]));
        return flow.edges.flatMap((edge) => {
            const at = placed.get(edge.id);
            if (!at) return [];
            return [
                {
                    id: edge.id,
                    source: edge.source,
                    target: edge.target,
                    type: "arrow",
                    focusable: false,
                    data: { edge, placed: at },
                },
            ];
        });
    }, [flow, layout]);

    return (
        <CanvasContext.Provider value={{ text, selection, lit, onSelect, markers, compact }}>
            <Markers id={markers} />
            <ReactFlow
                aria-label={t.tasks.statusFlow.diagramLabel}
                deleteKeyCode={null}
                edges={edges}
                edgesFocusable={false}
                edgeTypes={edgeTypes}
                elementsSelectable={false}
                maxZoom={2}
                minZoom={0.2}
                nodes={nodes}
                nodesConnectable={false}
                nodesDraggable={false}
                nodesFocusable={false}
                nodeTypes={nodeTypes}
                proOptions={{ hideAttribution: true }}
                onEdgeClick={(_e, edge) => onSelect({ kind: "edge", id: edge.id })}
                onPaneClick={() => onSelect(null)}
            >
                <ViewButtons bounds={layout.bounds} onFullScreen={onFullScreen} />
                <Refit bounds={layout.bounds} />
            </ReactFlow>
        </CanvasContext.Provider>
    );
};

export const StatusFlowCanvas = (props: StatusFlowCanvasProps) => (
    <ReactFlowProvider>
        <Canvas {...props} />
    </ReactFlowProvider>
);
