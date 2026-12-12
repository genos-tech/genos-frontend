import { Box } from "@mui/joy";

import { g, type } from "../../../../../theme/tokens";
import { EDGE, WORD } from "../verdictColors";
import { MilestoneTitle } from "./MilestoneTitle";
import type { ProjectMapModel, ProjectMapShared } from "./projectMapText";

const ROW_H = 76;
const RAIL_W = 56;
const DOT_X = 44;
const R = 6;

/**
 * The phone map: one row per linked milestone in date order, a dot on a rail, and each link as a
 * curve beside the rail that ends at the one that waits (on the right in `ar`).
 */
export const ProjectLineMapRows = ({
    model,
    rtl,
    shared,
}: {
    model: ProjectMapModel;
    rtl: boolean;
    shared: ProjectMapShared;
}) => {
    const { onMap, links } = model;
    const { words } = shared;
    const rowOf = new Map(onMap.map((r, i) => [r.taskId, i]));
    const height = onMap.length * ROW_H;
    const x = (ltr: number) => (rtl ? RAIL_W - ltr : ltr);
    const y = (i: number) => i * ROW_H + 20;

    return (
        <Box sx={{ position: "relative" }}>
            <Box
                aria-hidden="true"
                component="svg"
                style={{ width: RAIL_W, height }}
                sx={{ position: "absolute", top: 0, insetInlineStart: 4 }}
                viewBox={`0 0 ${RAIL_W} ${height}`}
            >
                {links.map((link, k) => {
                    const y1 = y(rowOf.get(link.from)!);
                    const y2 = y(rowOf.get(link.to)!);
                    // Links side by side bow out by different amounts.
                    const bow = x(DOT_X - 28 - (k % 3) * 9);
                    const color = link.early ? g.danger.solid : g.accent.solid;
                    return (
                        <g key={`${link.from}-${link.to}`}>
                            <path
                                d={`M${x(DOT_X - R)},${y1} C${bow},${y1} ${bow},${y2} ${x(DOT_X - R - 7)},${y2}`}
                                data-link={`${link.from}-${link.to}`}
                                fill="none"
                                stroke={color}
                                strokeWidth={2}
                            />
                            <path
                                d={`M${x(DOT_X - R - 1)},${y2} L${x(DOT_X - R - 8)},${y2 - 4} L${x(DOT_X - R - 8)},${y2 + 4} Z`}
                                fill={color}
                            />
                        </g>
                    );
                })}
                {onMap.map((row, i) => (
                    <circle
                        key={row.taskId}
                        cx={x(DOT_X)}
                        cy={y(i)}
                        fill={g.surface.default}
                        r={R}
                        stroke={EDGE[row.verdict]}
                        strokeDasharray={row.dueFrom === "sprint" ? "3 2" : undefined}
                        strokeWidth={3}
                    />
                ))}
            </Box>
            <Box aria-label={words.text.mapLabel} role="list">
                {onMap.map((row) => (
                    <Box
                        key={row.taskId}
                        role="listitem"
                        sx={{
                            height: ROW_H,
                            boxSizing: "border-box",
                            paddingInlineStart: `${RAIL_W + 12}px`,
                            paddingInlineEnd: 2,
                            pt: 1,
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "flex-start",
                            borderTop: `1px solid ${g.border.subtle}`,
                            minWidth: 0,
                            "& > span": { maxWidth: "100%" },
                        }}
                    >
                        <MilestoneTitle row={row} shared={shared} oneLine />
                        <Box sx={{ ...type("body-xs"), color: g.text.secondary, ...ONE_LINE }}>
                            {row.displayId} · {words.dueText(row)} ·{" "}
                            <Box
                                component="span"
                                sx={{ fontWeight: 600, color: WORD[row.verdict] }}
                            >
                                {words.runway.verdicts[row.verdict]}
                            </Box>
                        </Box>
                        <Box sx={{ ...type("body-xs"), color: g.text.secondary, ...ONE_LINE }}>
                            {words.linkText(row)}
                        </Box>
                    </Box>
                ))}
            </Box>
        </Box>
    );
};

const ONE_LINE = {
    maxWidth: "100%",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
} as const;
