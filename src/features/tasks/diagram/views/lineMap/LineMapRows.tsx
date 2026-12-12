import { useRef, useState } from "react";
import { Box } from "@mui/joy";

import { g, type } from "../../../../../theme/tokens";
import { rulerDay, type Ruler } from "../../utils/lineMapGeometry";
import { chainColor, DENSE_LINKS, useLineMapText, type LineMapModel } from "./lineMapModel";
import { RowRuler } from "./RowRuler";
import { StopCard } from "./StopCard";
import type { DotMoveApi, DragTrack } from "./useDotMove";
import { useStopCard } from "./useStopCard";

const ROW_H = 56;
const COL_W = 14;
/** The columns together are no wider than this, so the titles keep their room. */
const COLS_MAX_W = 150;
const PAD = 12;
const R = 5.5;

type Props = {
    model: LineMapModel;
    rtl: boolean;
    selectedId: number | null;
    chain: Set<number> | null;
    onPick: (taskId: number | null) => void;
    mover: DotMoveApi;
    canMove: (taskId: number) => boolean;
    moveText: string;
    hintId: string;
    canLink: (taskId: number) => boolean;
    /** Opens the picker of what a task waits on. */
    onAddWait: (taskId: number) => void;
};

/**
 * The phone map: turned upright. One row per task in finish order, the lines are columns on
 * the left (on the right in `ar`). Each row is a button, so the keyboard and a screen reader
 * read it as a list.
 */
export const LineMapRows = ({
    model,
    rtl,
    selectedId,
    chain,
    onPick,
    mover,
    canMove,
    moveText,
    hintId,
    canLink,
    onAddWait,
}: Props) => {
    const { move } = mover;
    const { map, visibleCount, info, critical, criticalLinks } = model;
    const { dateOf, spareText, nameOf, waitsText, text } = useLineMapText();
    // The row whose card shows: the one under the mouse, the keyboard focus or a finger.
    const { cardId, show, hover, leave, keep, hide } = useStopCard();
    const touched = useRef(false);
    // The ruler of days over the row in hand, laid so that its day is under the finger.
    const [ruler, setRuler] = useState<Ruler | null>(null);
    const trackOf = (surface: HTMLElement, id: number, clientX: number): DragTrack => {
        const box = () => surface.getBoundingClientRect();
        let now: Ruler = {
            day: map.stopByTaskId.get(id)?.day ?? 0,
            x: clientX - box().left,
            width: box().width,
            slid: 0,
        };
        setRuler(now);
        return {
            dayAt: (at) => (surface.isConnected ? rulerDay(now, at - box().left, rtl) : null),
            view: () => {
                const { left, right, width } = box();
                return width > 0 ? { left, right } : { left: -Infinity, right: Infinity };
            },
            scrollBy: (px) => {
                now = { ...now, slid: now.slid + px };
                setRuler(now);
            },
        };
    };
    const ids = map.finishOrder.filter(
        (id) => (map.stopByTaskId.get(id)?.line ?? Infinity) < visibleCount && info.has(id)
    );
    const rowOf = new Map(ids.map((id, i) => [id, i]));
    // One column per row of the wide map: lines that never overlap in time share a column.
    const lines = map.lines.slice(0, visibleCount);
    const colCount = lines.reduce((m, l) => Math.max(m, l.row + 1), 1);
    const colW = Math.min(COL_W, COLS_MAX_W / colCount);
    const stripW = colCount * colW + PAD * 2;
    const colX = (line: number) => {
        const ltr = PAD + map.lines[line].row * colW + colW / 2;
        return rtl ? stripW - ltr : ltr;
    };
    const waits = new Map(
        ids.map((id) => [id, waitsText(info.get(id)!, info, model.isMilestone)])
    );
    // A row is taller when rows say what they wait on.
    const rowH = [...waits.values()].some(Boolean) ? ROW_H + 16 : ROW_H;
    const yOf = (row: number) => row * rowH + rowH / 2;
    const dim = (id: number) => (chain && !chain.has(id) ? 0.2 : 1);

    const focusRow = (from: number, delta: number, root: HTMLElement) => {
        const next = ids[(rowOf.get(from) ?? 0) + delta];
        if (next != null) root.querySelector<HTMLElement>(`[data-row="${next}"]`)?.focus();
    };

    return (
        <Box
            ref={mover.keepStill}
            aria-label={text.ariaLabel}
            role="group"
            sx={{ position: "relative", height: ids.length * rowH, minWidth: 0 }}
        >
            <Box
                aria-hidden="true"
                component="svg"
                style={{ width: stripW, height: ids.length * rowH }}
                sx={{ position: "absolute", top: 0, insetInlineStart: 0, pointerEvents: "none" }}
            >
                {map.lines.slice(0, visibleCount).map((line) => {
                    const rows = line.taskIds
                        .map((id) => rowOf.get(id))
                        .filter((r) => r != null) as number[];
                    if (rows.length === 0) return null;
                    const x = colX(line.index);
                    // The line's colour runs over its open tasks; the history before is grey.
                    const open = line.taskIds.flatMap((id) =>
                        !info.get(id)?.done && rowOf.has(id) ? [rowOf.get(id) as number] : []
                    );
                    const red = line.taskIds.flatMap((id) =>
                        critical.has(id) && rowOf.has(id) ? [rowOf.get(id) as number] : []
                    );
                    const bar = (of: number[], onChain: boolean, stroke = chainColor(onChain)) => (
                        <line
                            opacity={onChain ? 1 : 0.55}
                            stroke={stroke}
                            strokeWidth={3}
                            x1={x}
                            x2={x}
                            y1={yOf(Math.min(...of))}
                            y2={yOf(Math.max(...of))}
                        />
                    );
                    // With a task picked, only the part of its chain stays strong.
                    const picked = line.taskIds.filter((id) => chain?.has(id) && rowOf.has(id));
                    return (
                        <g key={line.index}>
                            <g opacity={chain ? 0.2 : 1}>
                                {open.length < rows.length && bar(rows, false, g.border.strong)}
                                {open.length > 0 && bar(open, false)}
                                {red.length > 1 && bar(red, true)}
                            </g>
                            {picked.length > 1 &&
                                bar(
                                    picked.map((id) => rowOf.get(id) as number),
                                    picked.every((id) => critical.has(id))
                                )}
                        </g>
                    );
                })}
                {/* The links between two columns. */}
                {map.links.map((l) => {
                    const a = rowOf.get(l.fromTaskId);
                    const b = rowOf.get(l.toTaskId);
                    if (a == null || b == null) return null;
                    const x1 = colX(l.fromLine);
                    const x2 = colX(l.toLine);
                    const mid = (yOf(a) + yOf(b)) / 2;
                    const picked = chain?.has(l.fromTaskId) && chain.has(l.toTaskId);
                    // Two lines in one column: bow out sideways, or the link would lie along
                    // the column and read as part of a line.
                    const bow = x1 === x2 ? (rtl ? -1 : 1) * colW * 1.5 : 0;
                    // 1 when the curve comes down onto the task, -1 when it comes up.
                    const down = b >= a ? 1 : -1;
                    const tip = yOf(b) - down * (R + 1);
                    const key = `${l.fromTaskId}-${l.toTaskId}`;
                    const isRed = !chain && criticalLinks.has(key);
                    const color = picked ? g.accent.solid : chainColor(isRed);
                    const faded = map.links.length > DENSE_LINKS ? 0.25 : 0.6;
                    return (
                        <g key={key} opacity={chain ? (picked ? 1 : 0.1) : isRed ? 1 : faded}>
                            <path
                                d={`M${x1},${yOf(a)} C${x1 + bow},${mid} ${x2 + bow},${mid} ${x2},${tip}`}
                                data-link={key}
                                fill="none"
                                stroke={color}
                                strokeWidth={picked || isRed ? 2 : 1.25}
                            />
                            <path d={`M${x2},${tip} l-3.5,${-down * 6} l7,0 Z`} fill={color} />
                        </g>
                    );
                })}
                {ids.map((id) => {
                    const stop = map.stopByTaskId.get(id);
                    const task = info.get(id);
                    if (!stop || !task) return null;
                    const cx = colX(stop.line);
                    const cy = yOf(rowOf.get(id) as number);
                    return (
                        <g key={id} opacity={dim(id)}>
                            <circle
                                cx={cx}
                                cy={cy}
                                fill={g.surface.default}
                                r={R}
                                strokeDasharray={task.scheduled.estimated ? "2.5 2" : undefined}
                                strokeWidth={task.scheduled.late ? 2.5 : 2}
                                stroke={
                                    task.done
                                        ? g.border.strong
                                        : task.scheduled.late
                                          ? g.danger.solid
                                          : chainColor(critical.has(id))
                                }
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
                        aria-describedby={canMove(id) ? hintId : undefined}
                        aria-label={[nameOf(task), waits.get(id)].filter(Boolean).join(", ")}
                        aria-pressed={sel}
                        component="button"
                        data-row={id}
                        aria-keyshortcuts={
                            canMove(id) ? "Shift+ArrowLeft Shift+ArrowRight" : undefined
                        }
                        sx={{
                            position: "absolute",
                            top: i * rowH,
                            insetInline: 0,
                            height: rowH,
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
                            background:
                                sel || move?.taskId === id ? g.accent.subtle : "transparent",
                            // A sideways drag is ours, a swipe up or down scrolls the list.
                            touchAction: "pan-y",
                            userSelect: "none",
                            WebkitTouchCallout: "none",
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
                        onBlur={() => {
                            hide();
                            mover.onBlur();
                        }}
                        onClick={() => {
                            if (mover.swallowed()) return;
                            // A tap shows the card. After a mouse click the panel explains.
                            if (touched.current && !sel) show(id);
                            else hide();
                            touched.current = false;
                            onPick(sel ? null : id);
                        }}
                        onFocus={(e: React.FocusEvent<HTMLElement>) => {
                            // Only a focus the keyboard made: a tap is handled by the click.
                            if (e.currentTarget.matches(":focus-visible")) show(id);
                        }}
                        onKeyDown={(e: React.KeyboardEvent<HTMLElement>) => {
                            const root = e.currentTarget.parentElement as HTMLElement;
                            if (mover.onKey(e, id, rtl)) {
                                hide();
                                return;
                            }
                            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                                e.preventDefault();
                                focusRow(id, e.key === "ArrowDown" ? 1 : -1, root);
                            } else if (
                                e.key === "Escape" &&
                                (cardId != null || selectedId != null)
                            ) {
                                // Closes the card, then clears the pick: the dialog stays.
                                e.preventDefault();
                                e.stopPropagation();
                                if (cardId != null) hide();
                                else onPick(null);
                            }
                        }}
                        onPointerDown={(e: React.PointerEvent) => {
                            touched.current = e.pointerType !== "mouse";
                            const surface = e.currentTarget.parentElement;
                            if (surface) mover.press(e, id, trackOf(surface, id, e.clientX));
                        }}
                        onPointerEnter={(e: React.PointerEvent) => {
                            if (e.pointerType === "mouse" && !move) hover(id);
                        }}
                        // A lifted finger "leaves" too: its card stays.
                        onPointerLeave={(e: React.PointerEvent) => {
                            if (e.pointerType === "mouse") leave();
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
                                    fontWeight: task.done ? 400 : 500,
                                    color: task.done ? g.text.secondary : undefined,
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
                        {waits.get(id) && (
                            <Box
                                component="span"
                                sx={{
                                    ...type("body-xs"),
                                    color: g.text.tertiary,
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                }}
                            >
                                {waits.get(id)}
                            </Box>
                        )}
                    </Box>
                );
            })}
            {move && move.by !== "keys" && ruler && rowOf.has(move.taskId) && (
                <RowRuler
                    height={rowH}
                    move={move}
                    mover={mover}
                    rtl={rtl}
                    ruler={ruler}
                    text={moveText}
                    top={rowOf.get(move.taskId)! * rowH}
                    color={
                        info.get(move.taskId)?.scheduled.late
                            ? g.danger.solid
                            : chainColor(critical.has(move.taskId))
                    }
                />
            )}
            {move?.by === "keys" && rowOf.has(move.taskId) && (
                <Box
                    data-testid="line-map-move"
                    sx={{
                        ...type("body-sm"),
                        position: "absolute",
                        top: rowOf.get(move.taskId)! * rowH + 4,
                        insetInlineEnd: 8,
                        px: 1,
                        py: 0.25,
                        borderRadius: "sm",
                        border: `1px solid ${g.accent.solid}`,
                        background: g.surface.raised,
                        boxShadow: g.shadow.md,
                        color: g.text.primary,
                        fontWeight: 600,
                        pointerEvents: "none",
                    }}
                >
                    {moveText}
                </Box>
            )}
            {!move && cardId != null && info.has(cardId) && rowOf.has(cardId) && (
                <StopCard
                    key={cardId}
                    box={{ left: 0, top: rowOf.get(cardId)! * rowH, width: "100%", height: rowH }}
                    task={info.get(cardId)!}
                    onEnter={keep}
                    onLeave={leave}
                    onAddWait={
                        canLink(cardId)
                            ? () => {
                                  hide();
                                  onAddWait(cardId);
                              }
                            : undefined
                    }
                />
            )}
        </Box>
    );
};
