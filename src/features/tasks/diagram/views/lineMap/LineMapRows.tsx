import { useState } from "react";
import { Box } from "@mui/joy";

import { fmt } from "../../../../../i18n";
import { g, textScale, type } from "../../../../../theme/tokens";
import { START_R, type Ruler } from "../../utils/lineMapGeometry";
import { DENSE_LINKS, useLineMapText, type LineMapModel } from "./lineMapModel";
import { plainPlus } from "./linkRules";
import { RowRuler } from "./RowRuler";
import { rulerTrack } from "./rulerTrack";
import { FlagIcon, StatusDot } from "./StatusDot";
import { LATE_COLOR, lineDash, lineOpacity, LOOK_COLOR, lookOf } from "./statusLook";
import { StopCard, StopFacts } from "./StopCard";
import type { DotMoveApi } from "./useDotMove";
import { useStopCard } from "./useStopCard";

const ROW_H = 56;
const COL_W = 14;
/** The columns together are no wider than this, so the titles keep their room. */
const COLS_MAX_W = 150;
const PAD = 12;
const R = 6.5;
/** How far above a task's dot its start stands. */
const START_DY = 15;

type Props = {
    model: LineMapModel;
    rtl: boolean;
    /** Opens the task's own modal over the map. */
    onOpen: (taskId: number) => void;
    mover: DotMoveApi;
    canMove: (taskId: number) => boolean;
    moveText: string;
    hintId: string;
    canLink: (taskId: number) => boolean;
    /** Opens the picker of what a task waits on. */
    onAddWait: (taskId: number) => void;
    /** Opens the picker of a task's start and due dates: what a tap on its dots does. */
    onDates?: (taskId: number) => void;
};

/**
 * The phone map: turned upright. One row per task in finish order, the lines are columns on
 * the left (on the right in `ar`). Each row is a button, so the keyboard and a screen reader
 * read it as a list.
 */
export const LineMapRows = ({
    model,
    rtl,
    onOpen,
    mover,
    canMove,
    moveText,
    hintId,
    canLink,
    onAddWait,
    onDates,
}: Props) => {
    const { move } = mover;
    const { map, visibleCount, info, critical, criticalLinks } = model;
    const { dateOf, spareText, nameOf, waitsText, text } = useLineMapText();
    // The row whose card shows: the one under the mouse, the keyboard focus or a held finger.
    // Its chain stays strong and the rest fades.
    const { cardId, show, hover, leave, keep, hide, leaveFor, cameBack, moveOn, blurred } =
        useStopCard();
    const chain = cardId != null && info.has(cardId) ? model.chainOf(cardId) : null;
    // The ruler of days over the row in hand, laid so that its day is under the finger.
    const [ruler, setRuler] = useState<Ruler | null>(null);
    const trackOf = (surface: HTMLElement, id: number, clientX: number) =>
        rulerTrack(surface, map.stopByTaskId.get(id)?.day ?? 0, clientX, rtl, setRuler);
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
    const rowH = ([...waits.values()].some(Boolean) ? ROW_H + 16 : ROW_H) * textScale();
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
                    const rows = line.taskIds.filter((id) => rowOf.has(id));
                    const x = colX(line.index);
                    // Each leg has the look of the task it leads to. With a task picked, only
                    // the legs of its chain stay strong.
                    return (
                        <g key={line.index}>
                            {rows.slice(1).map((id, i) => {
                                const look = lookOf(info.get(id)!);
                                const main = critical.has(id) && critical.has(rows[i]);
                                const w = main ? 6 : 3;
                                const off = chain && !(chain.has(id) && chain.has(rows[i]));
                                return (
                                    <line
                                        key={id}
                                        data-leg={id}
                                        opacity={off ? 0.2 : lineOpacity(look)}
                                        stroke={LOOK_COLOR[look]}
                                        strokeDasharray={lineDash(look, w)}
                                        strokeLinecap="round"
                                        strokeWidth={w}
                                        x1={x}
                                        x2={x}
                                        y1={yOf(rowOf.get(rows[i]) as number)}
                                        y2={yOf(rowOf.get(id) as number)}
                                    />
                                );
                            })}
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
                    const main = !chain && criticalLinks.has(key);
                    const color = picked
                        ? g.accent.solid
                        : main
                          ? g.text.secondary
                          : g.text.tertiary;
                    const faded = map.links.length > DENSE_LINKS ? 0.25 : 0.6;
                    return (
                        <g key={key} opacity={chain ? (picked ? 1 : 0.1) : main ? 1 : faded}>
                            <path
                                d={`M${x1},${yOf(a)} C${x1 + bow},${mid} ${x2 + bow},${mid} ${x2},${tip}`}
                                data-link={key}
                                fill="none"
                                stroke={color}
                                strokeWidth={main ? 3 : picked ? 2 : 1.25}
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
                            {!task.done && (canMove(id) || task.scheduled.savedStart) && (
                                // The start, above the task's dot: filled when set.
                                <circle
                                    cx={cx}
                                    cy={cy - START_DY}
                                    data-saved={task.scheduled.savedStart ? "true" : "false"}
                                    data-start={id}
                                    r={task.scheduled.savedStart ? START_R : START_R - 0.5}
                                    strokeWidth={1.5}
                                    fill={
                                        task.scheduled.savedStart
                                            ? g.text.primary
                                            : g.surface.default
                                    }
                                    stroke={
                                        task.scheduled.savedStart
                                            ? g.surface.default
                                            : g.text.secondary
                                    }
                                />
                            )}
                            <StatusDot
                                cx={cx}
                                cy={cy}
                                dashed={task.scheduled.estimated}
                                late={task.scheduled.late}
                                look={lookOf(task)}
                                r={R}
                            />
                        </g>
                    );
                })}
            </Box>
            {ids.map((id, i) => {
                const task = info.get(id);
                if (!task) return null;
                return (
                    <Box
                        key={id}
                        aria-describedby={canMove(id) ? hintId : undefined}
                        aria-haspopup="dialog"
                        aria-label={[nameOf(task), waits.get(id)].filter(Boolean).join(", ")}
                        component="button"
                        data-row={id}
                        aria-keyshortcuts={
                            [canMove(id) && "Shift+ArrowLeft Shift+ArrowRight", canLink(id) && "+"]
                                .filter(Boolean)
                                .join(" ") || undefined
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
                            background: move?.taskId === id ? g.accent.subtle : "transparent",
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
                            blurred(id);
                            mover.onBlur();
                        }}
                        onClick={() => {
                            if (mover.swallowed()) return;
                            leaveFor(id);
                            onOpen(id);
                        }}
                        onFocus={(e: React.FocusEvent<HTMLElement>) => {
                            // Only a focus the keyboard made: a tap is handled by the click.
                            if (!cameBack(id) && e.currentTarget.matches(":focus-visible"))
                                show(id);
                        }}
                        onKeyDown={(e: React.KeyboardEvent<HTMLElement>) => {
                            const root = e.currentTarget.parentElement as HTMLElement;
                            moveOn();
                            if (mover.onKey(e, id, rtl)) {
                                hide();
                                return;
                            }
                            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                                e.preventDefault();
                                focusRow(id, e.key === "ArrowDown" ? 1 : -1, root);
                            } else if (plainPlus(e) && canLink(id)) {
                                // The card's "Add to Blocked by", which a keyboard cannot
                                // walk into.
                                e.preventDefault();
                                leaveFor(id);
                                onAddWait(id);
                            } else if (e.key === "Escape" && cardId != null) {
                                // Closes the card: the dialog stays.
                                e.preventDefault();
                                e.stopPropagation();
                                hide();
                            }
                        }}
                        onPointerDown={(e: React.PointerEvent) => {
                            const surface = e.currentTarget.parentElement;
                            if (surface)
                                mover.press(e, id, trackOf(surface, id, e.clientX), () =>
                                    show(id)
                                );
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
                                    color: g.text.secondary,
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
                                display: "flex",
                                alignItems: "center",
                                gap: 0.5,
                                color: task.scheduled.late ? g.danger.text : g.text.secondary,
                            }}
                        >
                            {id === model.facts.deciding?.task.taskId && <FlagIcon />}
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
                                    // Orange: it starts while what it waits on still runs; red
                                    // when that pushes it past its due date (MIP-3227).
                                    color: !task.overlapWith?.length
                                        ? g.text.secondary
                                        : task.scheduled.pushed
                                          ? g.danger.text
                                          : g.warning.text,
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
            {/* The dots of a row take the tap for themselves. */}
            <Box
                sx={{
                    position: "absolute",
                    top: 0,
                    insetInlineStart: 0,
                    width: stripW,
                    height: 0,
                }}
            >
                {ids.map((id, i) => {
                    const stop = map.stopByTaskId.get(id);
                    const task = info.get(id);
                    if (!stop || !task || task.done || !canMove(id)) return null;
                    return (
                        <Box
                            key={id}
                            aria-label={fmt(text.editDates, { id: task.displayId })}
                            component="button"
                            data-dates={id}
                            style={{ left: colX(stop.line) - 16, top: i * rowH + rowH / 2 - 26 }}
                            title={fmt(text.editDates, { id: task.displayId })}
                            type="button"
                            sx={{
                                position: "absolute",
                                width: 32,
                                height: 40,
                                p: 0,
                                border: 0,
                                background: "transparent",
                                cursor: "pointer",
                                borderRadius: "sm",
                                "&:focus-visible": { outline: `2px solid ${g.focus}` },
                            }}
                            onClick={() => onDates?.(id)}
                        />
                    );
                })}
            </Box>
            {move && move.by !== "keys" && ruler && rowOf.has(move.taskId) && (
                <RowRuler
                    height={rowH}
                    move={move}
                    mover={mover}
                    rtl={rtl}
                    ruler={ruler}
                    text={moveText}
                    top={rowOf.get(move.taskId)! * rowH}
                    workingDays={model.workingDays}
                    color={
                        info.get(move.taskId)?.scheduled.late
                            ? LATE_COLOR
                            : LOOK_COLOR[lookOf(info.get(move.taskId)!)]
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
                    facts={
                        <StopFacts targetSource={model.targetSource} task={info.get(cardId)!} />
                    }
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
