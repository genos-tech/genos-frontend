import { Box } from "@mui/joy";

import { fmt, useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { g, textScale, type } from "../../../../../theme/tokens";
import { START_R } from "../../utils/lineMapGeometry";
import { WORD } from "../verdictColors";
import { MilestoneTitle } from "./MilestoneTitle";
import type { ProjectMapModel, ProjectMapShared } from "./projectMapText";
import { VerdictDot } from "./VerdictDot";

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
    canMove = () => false,
    onDates,
}: {
    model: ProjectMapModel;
    rtl: boolean;
    shared: ProjectMapShared;
    /** Whose dates can change from here; none where not given. */
    canMove?: (taskId: number) => boolean;
    /** Opens the picker of a milestone's start and due dates: what a tap on its dots does. */
    onDates?: (taskId: number) => void;
}) => {
    const { t } = useTranslation(withTasks);
    const lineMap = t.tasks.diagram.lineMap;
    const { onMap, links } = model;
    const { words } = shared;
    const rowOf = new Map(onMap.map((r, i) => [r.taskId, i]));
    // A row holds three lines of text, so it grows with the browser's text size.
    const scale = textScale();
    const rowH = ROW_H * scale;
    const height = onMap.length * rowH;
    const x = (ltr: number) => (rtl ? RAIL_W - ltr : ltr);
    // Level with the title: the row's top padding, then half a title line.
    const y = (i: number) => i * rowH + 8 + 12 * scale;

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
                    const color = link.early ? g.danger.solid : g.text.tertiary;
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
                    <g key={row.taskId}>
                        {(canMove(row.taskId) || row.savedStart) && (
                            // The start, above the date's dot: filled when set.
                            <circle
                                cx={x(DOT_X)}
                                cy={y(i) - 13}
                                data-saved={row.savedStart ? "true" : "false"}
                                data-start={row.taskId}
                                fill={row.savedStart ? g.text.primary : g.surface.default}
                                r={row.savedStart ? START_R : START_R - 0.5}
                                stroke={row.savedStart ? g.surface.default : g.text.secondary}
                                strokeWidth={1.5}
                            />
                        )}
                        <VerdictDot
                            cx={x(DOT_X)}
                            cy={y(i)}
                            dashed={row.dueFrom === "sprint"}
                            r={R}
                            verdict={row.verdict}
                        />
                    </g>
                ))}
            </Box>
            {/* The dots of a row take the tap for themselves. */}
            <Box
                sx={{
                    position: "absolute",
                    top: 0,
                    insetInlineStart: 4,
                    width: RAIL_W,
                    height: 0,
                    zIndex: 1,
                }}
            >
                {onMap.map(
                    (row, i) =>
                        canMove(row.taskId) && (
                            <Box
                                key={row.taskId}
                                component="button"
                                data-dates={row.taskId}
                                style={{ left: x(DOT_X) - 16, top: y(i) - 20 }}
                                type="button"
                                aria-label={fmt(lineMap.editDates, {
                                    id: row.displayId ?? row.title ?? "",
                                })}
                                sx={{
                                    position: "absolute",
                                    width: 32,
                                    height: 36,
                                    p: 0,
                                    border: 0,
                                    background: "transparent",
                                    cursor: "pointer",
                                    borderRadius: "sm",
                                    "&:focus-visible": { outline: `2px solid ${g.focus}` },
                                }}
                                title={fmt(lineMap.editDates, {
                                    id: row.displayId ?? row.title ?? "",
                                })}
                                onClick={() => onDates?.(row.taskId)}
                            />
                        )
                )}
            </Box>
            <Box aria-label={words.text.mapLabel} role="list">
                {onMap.map((row) => (
                    <Box
                        key={row.taskId}
                        role="listitem"
                        sx={{
                            height: rowH,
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
