/**
 * The status flow in words (MIP-2623): one status after another with the moves out of it. The
 * same content as the diagram, for reading on a small screen, by keyboard and by screen reader.
 */
import { ReactNode } from "react";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import BoltRoundedIcon from "@mui/icons-material/BoltRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import { Box } from "@mui/joy";

import { useTranslation } from "../../../i18n";
import { withTasks } from "../../../i18n/sections/tasks";
import { focusRing, g, type } from "../../../theme/tokens";
import { StatusLabel } from "../components/meta/StatusLabel";
import {
    edgeFaded,
    type StatusFlow,
    type StatusFlowEdge,
    type StatusFlowNode,
} from "./buildStatusFlow";
import { ExternalStatus } from "./ExternalStatus";
import { arrowColor, FADED } from "./flowStyles";
import { SelfRule } from "./SelfRule";
import type { FlowSelection } from "./StatusFlowCanvas";
import type { FlowText } from "./useFlowText";

export type FlowListProps = {
    flow: StatusFlow;
    text: FlowText;
    selection: FlowSelection;
    onSelect: (selection: FlowSelection) => void;
    /** The card of the selected move, drawn under it. */
    card: ReactNode;
};

/** A box's name, with what its box says beside it: turned off, or the status it gets. */
const Name = ({ node, text }: { node: StatusFlowNode; text: FlowText }) => {
    const { t } = useTranslation(withTasks);
    const quiet = { ...type("body-xs"), color: g.text.tertiary };
    if (node.kind === "status") {
        return (
            <>
                <StatusLabel row={node.row} status={node.row.category} />
                {node.row.isArchived && (
                    <Box component="span" sx={{ ...quiet, marginInlineStart: 0.75 }}>
                        {t.tasks.statusFlow.off}
                    </Box>
                )}
            </>
        );
    }
    return (
        <>
            <bdi>{text.nodeName(node)}</bdi>
            {node.kind === "external" && (
                <Box component="span" sx={{ display: "inline-flex", ...quiet }}>
                    <ExternalStatus node={node} />
                </Box>
            )}
        </>
    );
};

export const FlowList = ({ flow, text, selection, onSelect, card }: FlowListProps) => {
    const { t } = useTranslation(withTasks);
    const words = t.tasks.statusFlow;
    const byId = new Map(flow.nodes.map((n) => [n.id, n]));
    // Every box something starts from, and every status, so a gap is read too.
    const sources = flow.nodes.filter(
        (n) => n.kind === "status" || flow.edges.some((e) => e.source === n.id)
    );
    const order = (n: StatusFlowNode) =>
        n.kind === "incoming" ? -1 : n.kind === "newTask" ? 0 : n.kind === "anyStatus" ? 2 : 1;
    const sorted = [...sources].sort((a, b) => order(a) - order(b));

    const move = (edge: StatusFlowEdge) => {
        const parts = text.labelParts(edge);
        const target = byId.get(edge.target) as StatusFlowNode;
        const pressed = selection?.kind === "edge" && selection.id === edge.id;
        const Icon = parts.needsFix
            ? ErrorOutlineRoundedIcon
            : edge.kind === "rule"
              ? BoltRoundedIcon
              : PlayArrowRoundedIcon;
        return (
            <Box key={edge.id} component="li">
                <Box
                    aria-expanded={pressed}
                    aria-label={text.arrowName(edge)}
                    component="button"
                    data-flow-edge={edge.id}
                    type="button"
                    sx={{
                        ...type("body-sm"),
                        display: "flex",
                        alignItems: "center",
                        flexWrap: "wrap",
                        columnGap: 0.75,
                        rowGap: 0.25,
                        width: "100%",
                        minHeight: 36,
                        px: 1,
                        py: 0.5,
                        background: pressed ? g.active : "none",
                        border: 0,
                        borderRadius: g.radius.sm,
                        color: g.text.primary,
                        font: "inherit",
                        textAlign: "start",
                        cursor: "pointer",
                        opacity: edgeFaded(edge) ? FADED : 1,
                        "@media (pointer: coarse)": { minHeight: 44 },
                        "&:hover": { background: g.hover },
                        "&:focus:not(:focus-visible)": { outline: "none" },
                        "&:focus-visible": focusRing,
                    }}
                    onClick={() => onSelect(pressed ? null : { kind: "edge", id: edge.id })}
                >
                    <Icon
                        sx={{
                            fontSize: 16,
                            flexShrink: 0,
                            color: arrowColor(edge.kind, parts.needsFix),
                        }}
                    />
                    <Box component="bdi" sx={{ fontWeight: 500, overflowWrap: "anywhere" }}>
                        {parts.title}
                    </Box>
                    {parts.extra && (
                        <Box component="span" sx={{ color: g.text.tertiary }}>
                            {parts.extra}
                        </Box>
                    )}
                    <ArrowForwardRoundedIcon
                        sx={{
                            fontSize: 14,
                            color: g.text.tertiary,
                            '[dir="rtl"] &': { transform: "scaleX(-1)" },
                        }}
                    />
                    <Name node={target} text={text} />
                    {parts.needsFix && (
                        <Box component="span" sx={{ color: g.danger.text, fontWeight: 600 }}>
                            {words.needsFix}
                        </Box>
                    )}
                    {parts.warned && (
                        <WarningAmberRoundedIcon sx={{ fontSize: 15, color: g.warning.text }} />
                    )}
                </Box>
                {pressed && card}
            </Box>
        );
    };

    return (
        <Box
            aria-label={words.listLabel}
            component="ul"
            data-testid="flow-list"
            sx={{ listStyle: "none", m: 0, p: 0 }}
        >
            {sorted.map((node) => {
                const out = flow.edges.filter((e) => e.source === node.id);
                const stays = flow.selfRules.filter((r) => r.nodeId === node.id);
                const touched = out.length > 0 || stays.length > 0 || !node.isolated;
                const firstArriving =
                    node.kind === "incoming" && sorted.find((n) => n.kind === "incoming") === node;
                return (
                    <Box
                        key={node.id}
                        component="li"
                        sx={{
                            px: 0.5,
                            py: 1,
                            "&:not(:first-of-type)": {
                                borderTop: `1px solid ${g.border.subtle}`,
                            },
                        }}
                    >
                        {firstArriving && (
                            <Box
                                component="h2"
                                sx={{
                                    ...type("body-xs"),
                                    m: 0,
                                    px: 1,
                                    pb: 0.5,
                                    color: g.text.tertiary,
                                    fontWeight: 600,
                                }}
                            >
                                {words.arrivesList}
                            </Box>
                        )}
                        <Box
                            component="h3"
                            sx={{
                                ...type("title-sm"),
                                m: 0,
                                px: 1,
                                pb: 0.25,
                                display: "flex",
                                "& [data-status-word]": {
                                    color: g.text.primary,
                                    fontWeight: 600,
                                },
                            }}
                        >
                            <Name node={node} text={text} />
                        </Box>
                        {out.length > 0 && (
                            <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
                                {out.map(move)}
                            </Box>
                        )}
                        {stays.map(({ item }) => (
                            <Box key={item.rule.ruleId} sx={{ px: 1 }}>
                                <SelfRule item={item} />
                            </Box>
                        ))}
                        {!out.length && !stays.length && (
                            <Box sx={{ ...type("body-xs"), color: g.text.tertiary, px: 1 }}>
                                {touched ? words.noWayOut : words.untouched}
                            </Box>
                        )}
                    </Box>
                );
            })}
        </Box>
    );
};
