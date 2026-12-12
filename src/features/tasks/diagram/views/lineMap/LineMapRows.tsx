import { useState } from "react";
import { Box } from "@mui/joy";

import { g, type } from "../../../../../theme/tokens";
import { lineColor, useLineMapText, type LineMapModel } from "./lineMapModel";
import { StopTip } from "./StopTip";

const ROW_H = 56;
const COL_W = 14;
const PAD = 12;
const R = 5.5;

type Props = {
    model: LineMapModel;
    rtl: boolean;
    selectedId: number | null;
    chain: Set<number> | null;
    onPick: (taskId: number | null) => void;
};

/**
 * The phone map: turned upright. One row per task in finish order, the lines are columns on
 * the left (on the right in `ar`). Each row is a button, so the keyboard and a screen reader
 * read it as a list.
 */
export const LineMapRows = ({ model, rtl, selectedId, chain, onPick }: Props) => {
    const { map, visibleCount, info } = model;
    const { dateOf, spareText, nameOf, stopTip, text } = useLineMapText();
    // The row whose tooltip shows: the one under the mouse or the keyboard focus.
    const [tipId, setTipId] = useState<number | null>(null);
    const ids = map.finishOrder.filter(
        (id) => (map.stopByTaskId.get(id)?.line ?? Infinity) < visibleCount && info.has(id)
    );
    const rowOf = new Map(ids.map((id, i) => [id, i]));
    const stripW = visibleCount * COL_W + PAD * 2;
    const colX = (line: number) => {
        const ltr = PAD + line * COL_W + COL_W / 2;
        return rtl ? stripW - ltr : ltr;
    };
    const yOf = (row: number) => row * ROW_H + ROW_H / 2;
    const dim = (id: number) => (chain && !chain.has(id) ? 0.2 : 1);

    const focusRow = (from: number, delta: number, root: HTMLElement) => {
        const next = ids[(rowOf.get(from) ?? 0) + delta];
        if (next != null) root.querySelector<HTMLElement>(`[data-row="${next}"]`)?.focus();
    };

    return (
        <Box
            aria-label={text.ariaLabel}
            role="group"
            sx={{ position: "relative", height: ids.length * ROW_H, minWidth: 0 }}
        >
            <Box
                aria-hidden="true"
                component="svg"
                style={{ width: stripW, height: ids.length * ROW_H }}
                sx={{ position: "absolute", top: 0, insetInlineStart: 0, pointerEvents: "none" }}
            >
                {map.lines.slice(0, visibleCount).map((line) => {
                    const rows = line.taskIds
                        .map((id) => rowOf.get(id))
                        .filter((r) => r != null) as number[];
                    if (rows.length === 0) return null;
                    const x = colX(line.index);
                    return (
                        <line
                            key={line.index}
                            opacity={0.55}
                            stroke={lineColor(line)}
                            strokeWidth={3}
                            x1={x}
                            x2={x}
                            y1={yOf(Math.min(...rows))}
                            y2={yOf(Math.max(...rows))}
                        />
                    );
                })}
                {ids.map((id) => {
                    const stop = map.stopByTaskId.get(id);
                    const task = info.get(id);
                    if (!stop || !task) return null;
                    const line = map.lines[stop.line];
                    const cx = colX(stop.line);
                    const cy = yOf(rowOf.get(id) as number);
                    return (
                        <g key={id} opacity={dim(id)}>
                            <circle
                                cx={cx}
                                cy={cy}
                                fill={g.surface.default}
                                r={R}
                                stroke={task.scheduled.late ? g.danger.solid : lineColor(line)}
                                strokeDasharray={task.scheduled.estimated ? "2.5 2" : undefined}
                                strokeWidth={task.scheduled.late ? 2.5 : 2}
                            />
                            {task.scheduled.late && (
                                <text
                                    fill={g.danger.text}
                                    fontSize={8}
                                    fontWeight={600}
                                    textAnchor="middle"
                                    x={cx}
                                    y={cy + 3}
                                >
                                    !
                                </text>
                            )}
                        </g>
                    );
                })}
            </Box>
            {ids.map((id, i) => {
                const task = info.get(id);
                if (!task) return null;
                const sel = id === selectedId;
                return (
                    <Box
                        key={id}
                        aria-label={nameOf(task)}
                        aria-pressed={sel}
                        component="button"
                        data-row={id}
                        sx={{
                            position: "absolute",
                            top: i * ROW_H,
                            insetInline: 0,
                            height: ROW_H,
                            // Rows off screen are not painted (up to 500 tasks).
                            contentVisibility: "auto",
                            display: "flex",
                            flexDirection: "column",
                            justifyContent: "center",
                            gap: 0.25,
                            paddingInlineStart: `${stripW + 4}px`,
                            paddingInlineEnd: 1.5,
                            border: 0,
                            borderBottom: `1px solid ${g.border.subtle}`,
                            background: sel ? g.accent.subtle : "transparent",
                            color: g.text.primary,
                            textAlign: "start",
                            cursor: "pointer",
                            opacity: dim(id),
                            font: "inherit",
                            "&:focus-visible": {
                                outline: `2px solid ${g.focus}`,
                                outlineOffset: -2,
                            },
                        }}
                        onBlur={() => setTipId(null)}
                        onClick={() => onPick(sel ? null : id)}
                        onPointerLeave={() => setTipId(null)}
                        onFocus={(e: React.FocusEvent<HTMLElement>) => {
                            // A tap focuses too: it picks the row, and the panel explains.
                            if (e.currentTarget.matches(":focus-visible")) setTipId(id);
                        }}
                        onKeyDown={(e: React.KeyboardEvent<HTMLElement>) => {
                            const root = e.currentTarget.parentElement as HTMLElement;
                            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                                e.preventDefault();
                                focusRow(id, e.key === "ArrowDown" ? 1 : -1, root);
                            } else if (
                                e.key === "Escape" &&
                                (tipId != null || selectedId != null)
                            ) {
                                // Closes the tooltip, then clears the pick: the dialog stays.
                                e.preventDefault();
                                e.stopPropagation();
                                if (tipId != null) setTipId(null);
                                else onPick(null);
                            }
                        }}
                        onPointerEnter={(e: React.PointerEvent) => {
                            if (e.pointerType === "mouse") setTipId(id);
                        }}
                    >
                        <Box sx={{ display: "flex", gap: 0.75, minWidth: 0, ...type("body-sm") }}>
                            <Box
                                component="span"
                                sx={{
                                    color: g.text.tertiary,
                                    fontFamily: "monospace",
                                    flexShrink: 0,
                                }}
                            >
                                {task.displayId}
                            </Box>
                            <Box
                                component="span"
                                sx={{
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                    fontWeight: 500,
                                }}
                            >
                                {task.title}
                            </Box>
                        </Box>
                        <Box
                            component="span"
                            sx={{
                                ...type("body-xs"),
                                color: task.scheduled.late ? g.danger.text : g.text.secondary,
                            }}
                        >
                            {[
                                dateOf(task),
                                task.scheduled.late
                                    ? text.late
                                    : spareText(task.scheduled.spareDays),
                            ]
                                .filter(Boolean)
                                .join(" · ")}
                        </Box>
                    </Box>
                );
            })}
            {tipId != null && info.has(tipId) && rowOf.has(tipId) && (
                // A box over the strip of lines, so `x` counts from the strip's own left edge
                // on whichever side the strip sits.
                <Box sx={{ position: "absolute", top: 0, insetInlineStart: 0, width: stripW }}>
                    <StopTip
                        key={tipId}
                        title={stopTip(info.get(tipId)!, model.targetSource)}
                        x={colX(map.stopByTaskId.get(tipId)!.line)}
                        y={yOf(rowOf.get(tipId)!)}
                    />
                </Box>
            )}
        </Box>
    );
};
