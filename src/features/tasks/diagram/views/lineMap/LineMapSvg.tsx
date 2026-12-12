import { useEffect, useMemo, useRef, useState } from "react";
import { Box } from "@mui/joy";

import { useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { g } from "../../../../../theme/tokens";
import { formatMonthDay } from "../../../../../utils/calendarDate";
import {
    AXIS_HEIGHT,
    buildAxis,
    isoOfDay,
    isWeekend,
    labelWidth,
    mondayOf,
    placeLabels,
    ROW_HEIGHT,
    workStartDay,
    xOfDay,
} from "../../utils/lineMapGeometry";
import { lineColor, useLineMapText, type LineMapModel } from "./lineMapModel";
import { StopTip } from "./StopTip";

const R = 7;

type Props = {
    model: LineMapModel;
    width: number;
    rtl: boolean;
    selectedId: number | null;
    chain: Set<number> | null;
    onPick: (taskId: number | null) => void;
};

const epochOf = (iso: string): number => {
    const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
    return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
};

const DIM = 0.2;

/**
 * The map: one horizontal line per chain of tasks, time left to right (right to left in `ar`).
 * Solid = days of work, dashed = waiting, faint tail = how late the line may end. Plain SVG with
 * design tokens; nothing is dragged.
 */
export const LineMapSvg = ({ model, width, rtl, selectedId, chain, onPick }: Props) => {
    const { locale } = useTranslation(withTasks);
    const { text, nameOf, stopTip } = useLineMapText();
    const { map, visibleCount, info } = model;
    const todayDay = map.axis === "epochDay" ? epochOf(model.todayIso) : null;
    const axis = useMemo(
        () => buildAxis(map, visibleCount, todayDay, width, rtl),
        [map, visibleCount, todayDay, width, rtl]
    );
    const lines = map.lines.slice(0, visibleCount);
    const rowCount = lines.reduce((m, l) => Math.max(m, l.row + 1), 1);
    const height = AXIS_HEIGHT + rowCount * ROW_HEIGHT;
    const yOf = (row: number) => AXIS_HEIGHT + row * ROW_HEIGHT + ROW_HEIGHT / 2;
    const x = (day: number) => xOfDay(axis, day);
    const dim = (id: number) => (chain && !chain.has(id) ? DIM : 1);
    const dateLabel = (day: number) => formatMonthDay(isoOfDay(day), locale) ?? "";

    // Labels: the tightest line first, each on the first free place of its row.
    const labels = useMemo(() => {
        const inputs = lines.flatMap((line) =>
            map.stops
                .filter((s) => s.line === line.index)
                .map((s) => ({
                    taskId: s.taskId,
                    row: line.row,
                    x: xOfDay(axis, s.day),
                    text: info.get(s.taskId)?.displayId ?? "",
                    prefer: s.labelSide,
                }))
        );
        return placeLabels(inputs);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [map, visibleCount, axis, info]);

    // A long milestone opens at Today.
    const todayRef = useRef<SVGRectElement | null>(null);
    const openedAtToday = useRef(false);
    useEffect(() => {
        if (!axis.weekly || width <= 0 || openedAtToday.current) return;
        openedAtToday.current = true;
        todayRef.current?.scrollIntoView?.({ inline: "center", block: "nearest" });
    }, [axis.weekly, width]);

    // A pick from the side panel may be far off: bring the stop into view.
    const svgRef = useRef<SVGSVGElement | null>(null);
    useEffect(() => {
        if (selectedId == null) return;
        svgRef.current
            ?.querySelector(`[data-stop="${selectedId}"]`)
            ?.scrollIntoView?.({ inline: "nearest", block: "nearest" });
    }, [selectedId, visibleCount]);

    // The stop whose tooltip shows: the one under the pointer or the keyboard focus.
    const [tipId, setTipId] = useState<number | null>(null);
    const tipStop = tipId != null ? map.stopByTaskId.get(tipId) : undefined;
    const tipTask = tipId != null ? info.get(tipId) : undefined;

    // Arrow keys: along a line (in reading order), or to the nearest stop of the line above/below.
    const stopsBy = useMemo(
        () => map.stops.filter((s) => s.line < visibleCount),
        [map.stops, visibleCount]
    );
    const move = (from: number, key: string): number | null => {
        const cur = map.stopByTaskId.get(from);
        if (!cur) return null;
        const line = map.lines[cur.line];
        if (key === "ArrowLeft" || key === "ArrowRight") {
            const forward = (key === "ArrowRight") !== rtl;
            const id = line.taskIds[cur.position + (forward ? 1 : -1)];
            return id ?? null;
        }
        const wantRow = line.row + (key === "ArrowDown" ? 1 : -1);
        let best: number | null = null;
        let bestDist = Infinity;
        for (const s of stopsBy) {
            if (map.lines[s.line].row !== wantRow) continue;
            const d = Math.abs(s.day - cur.day);
            if (d < bestDist) {
                best = s.taskId;
                bestDist = d;
            }
        }
        return best;
    };
    const onKeyDown = (e: React.KeyboardEvent<SVGGElement>, id: number) => {
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onPick(id === selectedId ? null : id);
        } else if (e.key === "Escape" && (tipId != null || selectedId != null)) {
            // Closes the tooltip, then clears the pick: the dialog around the map stays open.
            e.preventDefault();
            e.stopPropagation();
            if (tipId != null) setTipId(null);
            else onPick(null);
        } else if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
            const next = move(id, e.key);
            e.preventDefault();
            if (next != null)
                (
                    e.currentTarget.ownerSVGElement?.querySelector(
                        `[data-stop="${next}"]`
                    ) as SVGGElement | null
                )?.focus();
        }
    };
    const tabStop = stopsBy.some((s) => s.taskId === selectedId)
        ? selectedId
        : (stopsBy[0]?.taskId ?? null);

    // Axis ticks.
    const ticks: Array<{ day: number; label: string; major: boolean }> = [];
    for (let d = axis.firstDay; d <= axis.lastDay; d++) {
        if (map.axis !== "epochDay") break;
        const monday = d === mondayOf(d);
        if (axis.weekly) {
            if (monday) ticks.push({ day: d, label: dateLabel(d), major: true });
        } else if (!isWeekend(d)) {
            ticks.push({
                day: d,
                label: monday ? dateLabel(d) : String(new Date(d * 86_400_000).getUTCDate()),
                major: monday,
            });
        }
    }

    // A day number that would run into a Monday's date is left out.
    const mondays = ticks.filter((tk) => tk.major);
    const shownTicks = ticks.filter(
        (tk) =>
            tk.major ||
            mondays.every(
                (m) =>
                    Math.abs(tk.day - m.day) * axis.dayPx >=
                    (labelWidth(m.label) + labelWidth(tk.label)) / 2
            )
    );

    return (
        <>
            <Box
                aria-hidden="true"
                component="svg"
                style={{ width: axis.width, height: AXIS_HEIGHT, marginBottom: -AXIS_HEIGHT }}
                viewBox={`0 0 ${axis.width} ${AXIS_HEIGHT}`}
                sx={{
                    display: "block",
                    position: "sticky",
                    top: 0,
                    zIndex: 1,
                    background: g.surface.default,
                    "& text": { fontFamily: "inherit" },
                }}
            >
                {shownTicks.map((tk) => (
                    <text
                        key={tk.day}
                        fill={tk.major ? g.text.secondary : g.text.tertiary}
                        fontSize={11}
                        fontWeight={tk.major ? 600 : 400}
                        textAnchor="middle"
                        x={x(tk.day)}
                        y={AXIS_HEIGHT - 12}
                    >
                        {tk.label}
                    </text>
                ))}
                <line
                    stroke={g.border.default}
                    x1={0}
                    x2={axis.width}
                    y1={AXIS_HEIGHT - 2}
                    y2={AXIS_HEIGHT - 2}
                />
                {todayDay != null && (
                    <text
                        fill={g.accent.text}
                        fontSize={10.5}
                        fontWeight={600}
                        textAnchor="middle"
                        x={x(todayDay)}
                        y={11}
                    >
                        {text.today}
                    </text>
                )}
            </Box>
            <Box sx={{ position: "relative", width: "max-content" }}>
                <Box
                    ref={svgRef}
                    aria-label={text.ariaLabel}
                    component="svg"
                    role="group"
                    style={{ width: axis.width, height }}
                    viewBox={`0 0 ${axis.width} ${height}`}
                    sx={{
                        display: "block",
                        flexShrink: 0,
                        "& g[data-stop]": {
                            outline: "none",
                            cursor: "pointer",
                            // Kept clear of the sticky dates when scrolled to.
                            scrollMarginTop: `${AXIS_HEIGHT + 8}px`,
                        },
                        "& g[data-stop]:focus-visible .ring": {
                            stroke: g.focus,
                            strokeWidth: 3,
                            opacity: 1,
                        },
                        "& text": { fontFamily: "inherit" },
                    }}
                >
                    {map.axis === "epochDay" &&
                        !axis.weekly &&
                        Array.from(
                            { length: axis.lastDay - axis.firstDay + 1 },
                            (_, i) => axis.firstDay + i
                        )
                            .filter(isWeekend)
                            .map((d) => (
                                <rect
                                    key={d}
                                    fill={g.hover}
                                    height={height - AXIS_HEIGHT}
                                    width={axis.dayPx}
                                    x={Math.min(x(d), x(d + 1))}
                                    y={AXIS_HEIGHT}
                                />
                            ))}
                    {/* A click on the empty map clears the pick. */}
                    <rect
                        fill="transparent"
                        height={height}
                        width={axis.width}
                        onClick={() => onPick(null)}
                    />
                    {todayDay != null && (
                        <g aria-hidden="true">
                            <rect
                                ref={todayRef}
                                fill="none"
                                height={height}
                                width={2}
                                x={x(todayDay) - 1}
                                y={0}
                            />
                            <line
                                stroke={g.accent.solid}
                                strokeDasharray="4 3"
                                strokeWidth={1.5}
                                x1={x(todayDay)}
                                x2={x(todayDay)}
                                y1={AXIS_HEIGHT - 2}
                                y2={height}
                            />
                        </g>
                    )}
                    {/* Links between two lines. */}
                    {map.links
                        .filter((l) => l.fromLine < visibleCount && l.toLine < visibleCount)
                        .map((l) => {
                            const a = map.stopByTaskId.get(l.fromTaskId);
                            const b = map.stopByTaskId.get(l.toTaskId);
                            if (!a || !b) return null;
                            const x1 = x(a.day);
                            const x2 = x(b.day);
                            const y1 = yOf(map.lines[a.line].row);
                            const y2 = yOf(map.lines[b.line].row);
                            const mid = (x1 + x2) / 2;
                            return (
                                <path
                                    key={`${l.fromTaskId}-${l.toTaskId}`}
                                    d={`M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}`}
                                    fill="none"
                                    opacity={Math.min(dim(l.fromTaskId), dim(l.toTaskId)) * 0.7}
                                    stroke={g.text.tertiary}
                                    strokeDasharray="2 3"
                                    strokeWidth={1.25}
                                />
                            );
                        })}
                    {lines.map((line) => {
                        const y = yOf(line.row);
                        const color = lineColor(line);
                        const tasks = line.taskIds.map((id) => info.get(id)).filter((o) => !!o);
                        return (
                            <g key={line.index}>
                                {tasks.map((task, i) => {
                                    if (!task || map.axis !== "epochDay") return null;
                                    const s = task.scheduled;
                                    const endDay = epochOf(s.end ?? model.todayIso);
                                    const sx = x(
                                        workStartDay(
                                            endDay,
                                            s.effortDays,
                                            epochOf(s.start ?? s.end ?? model.todayIso)
                                        )
                                    );
                                    const ex = x(epochOf(s.end ?? model.todayIso));
                                    const prev = i > 0 ? tasks[i - 1] : null;
                                    const px = prev
                                        ? x(epochOf(prev.scheduled.end ?? model.todayIso))
                                        : null;
                                    return (
                                        <g key={task.taskId} opacity={dim(task.taskId)}>
                                            {px != null && (
                                                <line
                                                    stroke={color}
                                                    strokeDasharray="3 4"
                                                    strokeWidth={2}
                                                    x1={px}
                                                    x2={sx}
                                                    y1={y}
                                                    y2={y}
                                                />
                                            )}
                                            <line
                                                stroke={color}
                                                strokeLinecap="round"
                                                strokeWidth={5}
                                                x1={sx}
                                                x2={ex}
                                                y1={y}
                                                y2={y}
                                            />
                                        </g>
                                    );
                                })}
                                {map.axis !== "epochDay" && (
                                    <line
                                        opacity={0.6}
                                        stroke={color}
                                        strokeDasharray="3 4"
                                        strokeWidth={2}
                                        x1={x(line.startDay)}
                                        x2={x(line.endDay)}
                                        y1={y}
                                        y2={y}
                                    />
                                )}
                                {map.axis === "epochDay" &&
                                    tasks.length > 0 &&
                                    (() => {
                                        const last = tasks[tasks.length - 1];
                                        if (!last) return null;
                                        return (
                                            <line
                                                opacity={0.28 * dim(last.taskId)}
                                                stroke={color}
                                                strokeLinecap="round"
                                                strokeWidth={5}
                                                x2={x(line.endDay)}
                                                y1={y}
                                                y2={y}
                                                x1={x(
                                                    epochOf(last.scheduled.end ?? model.todayIso)
                                                )}
                                            />
                                        );
                                    })()}
                            </g>
                        );
                    })}
                    {lines.map((line) =>
                        map.stops
                            .filter((s) => s.line === line.index)
                            .map((s) => {
                                const task = info.get(s.taskId);
                                if (!task) return null;
                                const y = yOf(line.row);
                                const cx = x(s.day);
                                const color = lineColor(line);
                                const place = labels.get(s.taskId) ?? null;
                                const sel = s.taskId === selectedId;
                                return (
                                    <g
                                        key={s.taskId}
                                        aria-label={nameOf(task)}
                                        aria-pressed={sel}
                                        data-stop={s.taskId}
                                        opacity={dim(s.taskId)}
                                        role="button"
                                        tabIndex={s.taskId === tabStop ? 0 : -1}
                                        onBlur={() => setTipId(null)}
                                        onFocus={() => setTipId(s.taskId)}
                                        onKeyDown={(e) => onKeyDown(e, s.taskId)}
                                        onPointerLeave={() => setTipId(null)}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            // The panel explains the picked task from here.
                                            setTipId(null);
                                            onPick(sel ? null : s.taskId);
                                        }}
                                        onPointerEnter={(e) => {
                                            if (e.pointerType === "mouse") setTipId(s.taskId);
                                        }}
                                    >
                                        <circle
                                            className="ring"
                                            cx={cx}
                                            cy={y}
                                            fill="none"
                                            opacity={sel ? 1 : 0}
                                            r={R + 5}
                                            stroke={g.accent.solid}
                                            strokeWidth={2.5}
                                        />
                                        <circle
                                            cx={cx}
                                            cy={y}
                                            fill="transparent"
                                            r={Math.min(R + 8, Math.max(R, axis.dayPx / 2))}
                                        />
                                        <circle
                                            cx={cx}
                                            cy={y}
                                            fill={g.surface.default}
                                            r={R}
                                            stroke={task.scheduled.late ? g.danger.solid : color}
                                            strokeWidth={task.scheduled.late ? 3 : 2.5}
                                            strokeDasharray={
                                                task.scheduled.estimated ? "3 2" : undefined
                                            }
                                        />
                                        {task.scheduled.late && (
                                            <text
                                                fill={g.danger.text}
                                                fontSize={10}
                                                fontWeight={600}
                                                textAnchor="middle"
                                                x={cx}
                                                y={y + 3.5}
                                            >
                                                !
                                            </text>
                                        )}
                                        {place && (
                                            <text
                                                fill={sel ? g.text.primary : g.text.secondary}
                                                fontSize={11}
                                                fontWeight={sel ? 600 : 500}
                                                paintOrder="stroke"
                                                stroke={g.surface.default}
                                                strokeLinejoin="round"
                                                strokeWidth={3}
                                                textAnchor="middle"
                                                x={cx}
                                                y={
                                                    place.side === "above"
                                                        ? y - 14 - place.level * 14
                                                        : y + 22 + place.level * 14
                                                }
                                            >
                                                {task.displayId}
                                            </text>
                                        )}
                                    </g>
                                );
                            })
                    )}
                </Box>
                {tipStop && tipTask && tipStop.line < visibleCount && (
                    <StopTip
                        key={tipStop.taskId}
                        title={stopTip(tipTask, model.targetSource)}
                        x={x(tipStop.day)}
                        y={yOf(map.lines[tipStop.line].row)}
                    />
                )}
            </Box>
        </>
    );
};
