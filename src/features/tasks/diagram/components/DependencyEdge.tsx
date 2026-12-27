import { memo, useState } from "react";
import { BaseEdge, EdgeProps, getBezierPath } from "@xyflow/react";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { fmt, useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { rem } from "../../../../theme/tokens";
import { DEPENDENCY_COLOR, DEPENDENCY_COLOR_ACTIVE } from "../types";
import { LIT_EDGE_Z } from "../utils/lineage";
import { CanvasPortal } from "./CanvasPortal";

// Edge data carries the source/target titles so we can name the edge
// for assistive tech (via `<title>` on the SVG group) and label the
// hover tooltip on the rendered "blocks" chip.
type DependencyEdgeData = {
    sourceTitle?: string | null;
    targetTitle?: string | null;
    /** While a card is hovered (MIP-1278): the line joins two lit cards. */
    lineage?: "active";
};

// Below this length the label would cover the ends a line is moved by
// (React Flow's 20px grips) and leave nothing to grab (MIP-3162).
const LABEL_MIN_LENGTH = 96;

// Dashed amber bezier with an arrow head pointing blocker → blocked.
// Shows a small "blocks" label, where the line is long enough, so users
// learn the grammar without the legend; it brightens on hover/select.
export const DependencyEdge = memo(
    ({
        id,
        sourceX,
        sourceY,
        targetX,
        targetY,
        sourcePosition,
        targetPosition,
        selected,
        markerEnd,
        data,
    }: EdgeProps) => {
        const { t } = useTranslation(withTasks);
        const [hovered, setHovered] = useState(false);
        const [path, labelX, labelY] = getBezierPath({
            sourceX,
            sourceY,
            sourcePosition,
            targetX,
            targetY,
            targetPosition,
        });

        const active = selected || hovered;
        const stroke = active ? DEPENDENCY_COLOR_ACTIVE : DEPENDENCY_COLOR;

        const d = (data as DependencyEdgeData | undefined) ?? {};
        const tooltipText =
            d.sourceTitle && d.targetTitle
                ? fmt(t.tasks.diagram.tooltips.dependencyBlocks, {
                      source: d.sourceTitle,
                      target: d.targetTitle,
                  })
                : t.tasks.diagram.tooltips.dependencyDirection;

        return (
            <>
                <g onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
                    {/* SVG <title> element — the accessible name for the
                        edge. Not the `title` attribute. */}
                    <title>{tooltipText}</title>
                    {/* Invisible wider hit target so it's easier to
                        hover/click the edge. */}
                    <path
                        d={path}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={14}
                        style={{ cursor: "pointer" }}
                    />
                    <BaseEdge
                        markerEnd={markerEnd}
                        path={path}
                        style={{
                            stroke,
                            strokeWidth: active ? 2.5 : 1.75,
                            strokeDasharray: "6 4",
                            opacity: 0.9,
                            transition: "stroke 0.15s ease, stroke-width 0.15s ease",
                            pointerEvents: "none",
                        }}
                    />
                </g>
                {Math.hypot(targetX - sourceX, targetY - sourceY) >= LABEL_MIN_LENGTH && (
                    <CanvasPortal into="edge-labels">
                        <AppTooltip title={tooltipText}>
                            <div
                                className="nodrag nopan"
                                data-edge-id={id}
                                style={{
                                    position: "absolute",
                                    transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
                                    pointerEvents: "all",
                                    fontSize: rem(10),
                                    fontWeight: 700,
                                    letterSpacing: "0.06em",
                                    textTransform: "uppercase",
                                    padding: "2px 6px",
                                    borderRadius: 4,
                                    background: active
                                        ? "rgba(249,115,22,0.18)"
                                        : "rgba(249,115,22,0.06)",
                                    color: active ? "#f97316" : "rgba(249,115,22,0.65)",
                                    border: `1px solid ${
                                        active ? "rgba(249,115,22,0.45)" : "rgba(249,115,22,0.18)"
                                    }`,
                                    transition:
                                        "background 0.15s ease, color 0.15s ease, border-color 0.15s ease",
                                    userSelect: "none",
                                    // The label is beside its line, not in it: above the veil with it.
                                    zIndex: d.lineage === "active" ? LIT_EDGE_Z : undefined,
                                }}
                                onMouseEnter={() => setHovered(true)}
                                onMouseLeave={() => setHovered(false)}
                            >
                                {t.tasks.diagram.legend.blocks}
                            </div>
                        </AppTooltip>
                    </CanvasPortal>
                )}
            </>
        );
    }
);

DependencyEdge.displayName = "DependencyEdge";
