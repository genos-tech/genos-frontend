import { useEffect, useMemo, useRef } from "react";
import { Box } from "@mui/joy";

import { fmt, useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { g } from "../../../../../theme/tokens";
import { formatMonthDay } from "../../../../../utils/calendarDate";
import {
    AXIS_HEIGHT,
    buildAxis,
    fitLabel,
    isoOfDay,
    isWeekend,
    LABEL_LINE_PX,
    labelWidth,
    mondayOf,
    placeLabels,
    placeMarks,
    rowBands,
    workStartDay,
    xOfDay,
} from "../../utils/lineMapGeometry";
import { chainColor, DENSE_LINKS, useLineMapText, type LineMapModel } from "./lineMapModel";
import { StopCard } from "./StopCard";
import { useStopCard } from "./useStopCard";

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
/** A milestone name beside an outside diamond is cut to this width. */
const FROM_MAX_PX = 120;

/**
 * The map: one horizontal line per chain of tasks, time left to right (right to left in `ar`).
 * Solid = days of work, dashed = waiting, faint tail = how late the line may end. Plain SVG with
 * design tokens; nothing is dragged.
 */
export const LineMapSvg = ({ model, width, rtl, selectedId, chain, onPick }: Props) => {
    const { locale } = useTranslation(withTasks);
    const { text, nameOf, waitsText } = useLineMapText();
    const { map, visibleCount, info, critical, criticalLinks } = model;
    const todayDay = map.axis === "epochDay" ? epochOf(model.todayIso) : null;
    const dueDay = map.axis === "epochDay" && model.deadline ? epochOf(model.deadline.iso) : null;
    const axis = useMemo(
        () => buildAxis(map, visibleCount, todayDay, width, rtl, dueDay),
        [map, visibleCount, todayDay, width, rtl, dueDay]
    );
    const lines = map.lines.slice(0, visibleCount);
    const rowCount = lines.reduce((m, l) => Math.max(m, l.row + 1), 1);
    const x = (day: number) => xOfDay(axis, day);
    const dim = (id: number) => (chain && !chain.has(id) ? DIM : 1);
    const dateLabel = (day: number) => formatMonthDay(isoOfDay(day), locale) ?? "";

    // Labels: the tightest line first, each on the first free place of its row. A row is as tall
    // as its labels need.
    const { labels, froms, lineY, height } = useMemo(() => {
        const inputs = lines.flatMap((line) =>
            map.stops
                .filter((s) => s.line === line.index)
                .map((s) => ({
                    taskId: s.taskId,
                    row: line.row,
                    x: xOfDay(axis, s.day),
                    text: fitLabel(
                        info.get(s.taskId)?.title || info.get(s.taskId)?.displayId || ""
                    ),
                    prefer: s.labelSide,
                }))
        );
        // Where an outside blocker sits, under the stop: placed like a title (keyed by the
        // negative task id), so it never covers one.
        const outside = lines.flatMap((line) =>
            map.stops
                .filter((s) => s.line === line.index)
                .flatMap((s) => {
                    const names = (info.get(s.taskId)?.outsideWaits ?? []).flatMap((o) =>
                        o.from ? [o.from] : []
                    );
                    const unique = [...new Set(names)];
                    if (unique.length === 0) return [];
                    const more = unique.length > 1 ? ` +${unique.length - 1}` : "";
                    return [
                        {
                            taskId: -s.taskId,
                            row: line.row,
                            x: xOfDay(axis, s.day),
                            text: `◇ ${fitLabel(unique[0], FROM_MAX_PX)}${more}`,
                            prefer: "below" as const,
                        },
                    ];
                })
        );
        const all = [...inputs, ...outside];
        const placed = placeLabels(all, axis.width);
        const bands = rowBands(rowCount, all, placed);
        return {
            labels: new Map(inputs.map((i) => [i.taskId, { ...placed.get(i.taskId)!, i }])),
            froms: outside.map((i) => ({ ...placed.get(i.taskId)!, i })),
            lineY: bands.lineY,
            height: bands.height,
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [map, visibleCount, axis, info]);
    const yOf = (row: number) => lineY[row];
    const labelY = (y: number, side: "above" | "below", level: number) =>
        side === "above" ? y - 19 - level * LABEL_LINE_PX : y + 27 + level * LABEL_LINE_PX;

    // The links between lines, each as a curve that arrives from above or below its task, so it
    // never lies along the line it leaves or the one it joins. Red on the chain that sets the end
    // date; with a task picked, accent on its chain. The rest fade when there are many.
    const faded = map.links.length > DENSE_LINKS ? 0.25 : 0.7;
    const links = map.links
        .filter((l) => l.fromLine < visibleCount && l.toLine < visibleCount)
        .flatMap((l) => {
            const a = map.stopByTaskId.get(l.fromTaskId);
            const b = map.stopByTaskId.get(l.toTaskId);
            if (!a || !b) return [];
            const x1 = x(a.day);
            const x2 = x(b.day);
            const y1 = yOf(map.lines[a.line].row);
            const y2 = yOf(map.lines[b.line].row);
            // 1 when the curve comes down onto the task, -1 when it comes up.
            const down = y2 >= y1 ? 1 : -1;
            const tip = y2 - down * (R + 1);
            const mid = y1 === y2 ? y1 - 34 : (y1 + tip) / 2;
            const picked = !!chain && chain.has(l.fromTaskId) && chain.has(l.toTaskId);
            const key = `${l.fromTaskId}-${l.toTaskId}`;
            const red = !chain && criticalLinks.has(key);
            return [
                {
                    key,
                    d: `M${x1},${y1} C${x1},${mid} ${x2},${mid} ${x2},${tip}`,
                    head: `M${x2},${tip} L${x2 - 3.5},${tip - down * 6} L${x2 + 3.5},${tip - down * 6} Z`,
                    color: picked ? g.accent.solid : chainColor(red),
                    width: picked || red ? 2.25 : 1.25,
                    opacity: chain ? (picked ? 1 : 0.1) : red ? 1 : faded,
                    top: picked || red,
                },
            ];
        })
        // Drawn last, over the faded ones.
        .sort((a, b) => Number(a.top) - Number(b.top));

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

    // The stop whose card shows: the one under the pointer, the keyboard focus or a finger.
    const { cardId, show, hover, leave, keep, hide } = useStopCard();
    const cardStop = cardId != null ? map.stopByTaskId.get(cardId) : undefined;
    const cardTask = cardId != null ? info.get(cardId) : undefined;
    const touched = useRef(false);
    // The box the card stands beside: the dot and its title together.
    const cardBox = () => {
        if (!cardStop || cardStop.line >= visibleCount) return null;
        const y = yOf(map.lines[cardStop.line].row);
        const place = labels.get(cardStop.taskId);
        const ly = place ? labelY(y, place.side, place.level) : y;
        const top = Math.min(y - 12, ly - 11);
        return {
            left: x(cardStop.day) - 12,
            top,
            width: 24,
            height: Math.max(y + 12, ly + 4) - top,
        };
    };
    const card = cardBox();

    const dueText = model.deadline
        ? fmt(model.deadline.kind === "due" ? text.dueMark : text.sprintMark, {
              date: formatMonthDay(model.deadline.iso, locale) ?? model.deadline.iso,
          })
        : "";
    const marks =
        todayDay != null && dueDay != null
            ? placeMarks(
                  { x: x(todayDay), width: labelWidth(text.today) },
                  { x: x(dueDay), width: labelWidth(dueText) },
                  axis.width,
                  rtl
              )
            : null;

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
        } else if (e.key === "Escape" && (cardId != null || selectedId != null)) {
            // Closes the card, then clears the pick: the dialog around the map stays open.
            e.preventDefault();
            e.stopPropagation();
            if (cardId != null) hide();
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
                        x={marks?.today ?? x(todayDay)}
                        y={11}
                    >
                        {text.today}
                    </text>
                )}
                {dueDay != null && (
                    <text
                        data-testid="due-mark-label"
                        fill={g.text.primary}
                        fontSize={10.5}
                        fontWeight={600}
                        textAnchor="middle"
                        x={marks?.due ?? x(dueDay)}
                        y={11}
                    >
                        {dueText}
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
                    {dueDay != null && (
                        <line
                            aria-hidden="true"
                            data-testid="due-mark"
                            stroke={g.text.primary}
                            strokeDasharray="4 3"
                            // On the same day as Today the two colours take turns.
                            strokeDashoffset={dueDay === todayDay ? 3.5 : 0}
                            strokeWidth={1.5}
                            x1={x(dueDay)}
                            x2={x(dueDay)}
                            y1={AXIS_HEIGHT - 2}
                            y2={height}
                        />
                    )}
                    {links.map((l) => (
                        <path
                            key={l.key}
                            d={l.d}
                            data-link={l.key}
                            fill="none"
                            opacity={l.opacity}
                            stroke={l.color}
                            strokeWidth={l.width}
                        />
                    ))}
                    {lines.map((line) => {
                        const y = yOf(line.row);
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
                                    const color = chainColor(critical.has(task.taskId));
                                    return (
                                        <g key={task.taskId} opacity={dim(task.taskId)}>
                                            {px != null && (
                                                <line
                                                    stroke={chainColor(
                                                        critical.has(task.taskId) &&
                                                            critical.has(prev!.taskId)
                                                    )}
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
                                        stroke={chainColor(
                                            tasks.every((t) => critical.has(t!.taskId))
                                        )}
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
                                                stroke={chainColor(critical.has(last.taskId))}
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
                    {/* A title pushed a level away is tied to its stop. */}
                    {[...labels.entries()].map(([id, p]) => {
                        if (p.level === 0) return null;
                        const y = yOf(p.i.row);
                        const up = p.side === "above";
                        return (
                            <line
                                key={id}
                                opacity={dim(id) * 0.6}
                                stroke={g.border.strong}
                                x1={p.i.x}
                                x2={p.x}
                                y1={up ? y - R : y + R}
                                y2={labelY(y, p.side, p.level) + (up ? 4 : -10)}
                            />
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
                                const onChain = critical.has(s.taskId);
                                const place = labels.get(s.taskId);
                                const sel = s.taskId === selectedId;
                                return (
                                    <g
                                        key={s.taskId}
                                        aria-pressed={sel}
                                        data-stop={s.taskId}
                                        opacity={dim(s.taskId)}
                                        role="button"
                                        tabIndex={s.taskId === tabStop ? 0 : -1}
                                        aria-label={[
                                            nameOf(task),
                                            waitsText(task, info, model.isMilestone),
                                        ]
                                            .filter(Boolean)
                                            .join(", ")}
                                        onBlur={hide}
                                        onFocus={() => show(s.taskId)}
                                        onKeyDown={(e) => onKeyDown(e, s.taskId)}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            // A tap shows the card. After a mouse click the
                                            // panel explains the picked task.
                                            if (touched.current && !sel) show(s.taskId);
                                            else hide();
                                            touched.current = false;
                                            onPick(sel ? null : s.taskId);
                                        }}
                                        onPointerDown={(e) => {
                                            touched.current = e.pointerType !== "mouse";
                                        }}
                                        onPointerEnter={(e) => {
                                            if (e.pointerType === "mouse") hover(s.taskId);
                                        }}
                                        // A lifted finger "leaves" too: its card stays.
                                        onPointerLeave={(e) => {
                                            if (e.pointerType === "mouse") leave();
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
                                            stroke={
                                                task.scheduled.late
                                                    ? g.danger.solid
                                                    : chainColor(onChain)
                                            }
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
                                        {task.outsideWaits.length > 0 && (
                                            <path
                                                d={`M${cx - (rtl ? -1 : 1) * (R + 7)},${y - 5} l5,5 l-5,5 l-5,-5 Z`}
                                                data-outside={s.taskId}
                                                fill={g.surface.default}
                                                stroke={g.text.secondary}
                                                strokeWidth={1.5}
                                            />
                                        )}
                                        {place && (
                                            <text
                                                fill={
                                                    sel || onChain
                                                        ? g.text.primary
                                                        : g.text.secondary
                                                }
                                                fontSize={11}
                                                fontWeight={sel || onChain ? 600 : 400}
                                                paintOrder="stroke"
                                                stroke={g.surface.default}
                                                strokeLinejoin="round"
                                                strokeWidth={3}
                                                textAnchor="middle"
                                                x={place.x}
                                                y={labelY(y, place.side, place.level)}
                                            >
                                                {place.i.text}
                                            </text>
                                        )}
                                    </g>
                                );
                            })
                    )}
                    <g aria-hidden="true" pointerEvents="none">
                        {froms.map((p) => (
                            <text
                                key={p.i.taskId}
                                data-from={-p.i.taskId}
                                fill={g.text.secondary}
                                fontSize={10.5}
                                opacity={dim(-p.i.taskId)}
                                paintOrder="stroke"
                                stroke={g.surface.default}
                                strokeWidth={3}
                                textAnchor="middle"
                                x={p.x}
                                y={labelY(yOf(p.i.row), p.side, p.level)}
                            >
                                {p.i.text}
                            </text>
                        ))}
                        {links.map((l) => (
                            <path key={l.key} d={l.head} fill={l.color} opacity={l.opacity} />
                        ))}
                    </g>
                </Box>
                {card && cardTask && (
                    <StopCard
                        key={cardTask.taskId}
                        box={card}
                        task={cardTask}
                        onEnter={keep}
                        onLeave={leave}
                    />
                )}
            </Box>
        </>
    );
};
