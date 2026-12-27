import { useId, useLayoutEffect, useMemo, useRef } from "react";
import { Box } from "@mui/joy";

import { fmt, useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { g, textScale } from "../../../../../theme/tokens";
import {
    AXIS_HEIGHT,
    buildAxis,
    dayAtPointer,
    fitLabel,
    growLabels,
    isoOfDay,
    LABEL_LINE_PX,
    labelWidth,
    mondayOf,
    placeLabels,
    rowBands,
    startDayOfRow,
    startHandleX,
    startReach,
    xOfDay,
} from "../../utils/lineMapGeometry";
import type { MilestoneRow } from "../../utils/milestoneVerdict";
import { MoveMark } from "../lineMap/MoveMark";
import { NameGaps, type NameAt } from "../lineMap/NameGaps";
import { StartHandle } from "../lineMap/StartHandle";
import { StopCard } from "../lineMap/StopCard";
import { useDotAt, type DotMoveApi, type DragTrack } from "../lineMap/useDotMove";
import type { ProjectMapModel, ProjectMapShared } from "./projectMapText";
import { VerdictDot } from "./VerdictDot";

const R = 8;
/** A project spans months: a week is at least this many pixels a day. */
const WEEK_DAY_PX = 9;
/** A project has few stops, so a title may be longer than on a milestone's map. */
const TITLE_MAX_PX = 220;

/**
 * The map: each milestone on its due date, the chains of `layoutLineMap` as thick lines, every
 * other link as a curve, an arrow at the one that waits. Time runs right to left in `ar`.
 */
export const ProjectLineMapSvg = ({
    model,
    width: boxWidth,
    rtl,
    todayIso,
    shared,
    mover,
    startMover,
    canMove,
    hintId,
}: {
    model: ProjectMapModel;
    width: number;
    rtl: boolean;
    todayIso: string;
    shared: ProjectMapShared;
    mover: DotMoveApi;
    /** Moves a milestone's start handle (MIP-3227). */
    startMover: DotMoveApi;
    canMove: (taskId: number) => boolean;
    /** The id of the sentence that says how a date is changed from the keyboard. */
    hintId: string;
}) => {
    const { t } = useTranslation(withTasks);
    // Laid out as at the default text size, drawn `zoom` times as large (as in `LineMapSvg`).
    const zoom = textScale();
    // Whole units, down: rounded up, a map that fits would still scroll by a pixel.
    const width = Math.floor(boxWidth / zoom);
    const { map, links, rowById } = model;
    const { card, words } = shared;
    const todayDay = Math.round(Date.parse(`${todayIso}T00:00:00Z`) / 86_400_000);
    const axis = useMemo(
        () => buildAxis(map, map.lines.length, todayDay, width, rtl, null, WEEK_DAY_PX),
        [map, todayDay, width, rtl]
    );
    // While a dot moves it is drawn where it is held, and the map grows to the later side.
    const { move, refollow } = mover;
    const at = useDotAt(mover);
    const dayFor = (taskId: number) =>
        move?.taskId === taskId ? (at ?? move.day) : map.stopByTaskId.get(taskId)!.day;
    const moving = move && map.stopByTaskId.has(move.taskId) ? move : null;
    const grownTo = useRef(0);
    grownTo.current = moving
        ? Math.max(grownTo.current, Math.ceil(dayFor(moving.taskId)) + 14)
        : 0;
    const lastDay = Math.max(axis.lastDay, grownTo.current);
    const view =
        lastDay === axis.lastDay
            ? axis
            : {
                  ...axis,
                  lastDay,
                  width: axis.width + (lastDay - axis.lastDay) * axis.dayPx,
              };
    const x = (day: number) => xOfDay(view, day);
    const viewRef = useRef(view);
    viewRef.current = view;
    const startMove = startMover.move;
    const startAt = useDotAt(startMover);
    const refollowStart = startMover.refollow;
    useLayoutEffect(() => {
        refollow();
        refollowStart();
    }, [refollow, refollowStart, axis, view.width]);
    const svgRef = useRef<SVGSVGElement | null>(null);
    const trackOf = (svg: SVGSVGElement): DragTrack => {
        const scroller = svg.closest<HTMLElement>("[data-project-map-scroll]");
        // `scrollLeft` may keep whole pixels only: the rest is carried to the next step.
        let rest = 0;
        return {
            dayAt: (clientX) =>
                svg.isConnected
                    ? dayAtPointer(viewRef.current, svg.getBoundingClientRect(), clientX)
                    : null,
            view: () => {
                const box = scroller?.getBoundingClientRect();
                return box && box.width > 0
                    ? { left: box.left, right: box.left + (scroller?.clientWidth || box.width) }
                    : { left: -Infinity, right: Infinity };
            },
            scrollBy: (px) => {
                if (!scroller) return;
                const was = scroller.scrollLeft;
                scroller.scrollLeft = was + px + rest;
                const left = px + rest - (scroller.scrollLeft - was);
                rest = Math.abs(left) < 1 ? left : 0;
            },
        };
    };

    const { labels, lineY, height } = useMemo(() => {
        // A title goes on the side no curve comes to or leaves from.
        const under = new Set<number>();
        const rowOf = (id: number) => map.lines[map.stopByTaskId.get(id)!.line].row;
        for (const link of links) {
            if (rowOf(link.to) > rowOf(link.from)) under.add(link.to);
            if (rowOf(link.to) < rowOf(link.from)) under.add(link.from);
            // It crosses just over the lower of its two rows, through the titles that stand
            // above their stops there.
            const lower = Math.max(rowOf(link.from), rowOf(link.to));
            const [a, b] = [link.from, link.to]
                .map((id) => map.stopByTaskId.get(id)!.day)
                .sort((p, q) => p - q);
            if (rowOf(link.from) !== rowOf(link.to))
                for (const s of map.stops)
                    if (map.lines[s.line].row === lower && s.day > a && s.day < b)
                        under.add(s.taskId);
        }
        const inputs = map.stops.map((s) => {
            const full = rowById.get(s.taskId)?.title || rowById.get(s.taskId)?.displayId || "";
            return {
                taskId: s.taskId,
                row: map.lines[s.line].row,
                x: xOfDay(axis, s.day),
                text: fitLabel(full, TITLE_MAX_PX),
                full,
                prefer: under.has(s.taskId) ? ("below" as const) : ("above" as const),
            };
        });
        const placed = placeLabels(inputs, axis.width);
        const bands = rowBands(map.rowCount, inputs, placed);
        const grown = growLabels(inputs, placed, axis.width);
        return {
            labels: new Map(
                inputs.map((i) => {
                    const p = grown.get(i.taskId)!;
                    return [i.taskId, { ...p, i: { ...i, text: p.text } }];
                })
            ),
            ...bands,
        };
    }, [map, links, axis, rowById]);
    const yOfTask = (taskId: number) => lineY[map.lines[map.stopByTaskId.get(taskId)!.line].row];
    const xOfTask = (taskId: number) => x(dayFor(taskId));
    const labelY = (y: number, side: "above" | "below", level: number) =>
        side === "above" ? y - 20 - level * LABEL_LINE_PX : y + 28 + level * LABEL_LINE_PX;

    const paths = links.map((link) => {
        const from = map.stopByTaskId.get(link.from)!;
        const to = map.stopByTaskId.get(link.to)!;
        const x1 = xOfTask(link.from);
        const x2 = xOfTask(link.to);
        const y1 = yOfTask(link.from);
        const y2 = yOfTask(link.to);
        const color = link.early ? g.danger.solid : g.text.tertiary;
        const key = `${link.from}-${link.to}`;
        // Two stops in a row of one line: the line itself, pointing forward.
        if (from.line === to.line && to.position === from.position + 1) {
            const dir = x2 >= x1 ? 1 : -1;
            const tip = x2 - dir * (R + 2);
            return {
                key,
                color,
                width: 4,
                d: `M${x1},${y1} L${tip - dir * 7},${y2}`,
                head: `M${tip},${y2} L${tip - dir * 9},${y2 - 5.5} L${tip - dir * 9},${y2 + 5.5} Z`,
            };
        }
        // Else a curve that comes onto the one that waits from above or below; between two on
        // one row it bows under it, clear of the titles.
        const down = y2 > y1 ? 1 : -1;
        const tip = y2 - down * (R + 2);
        const mid = y1 === y2 ? y1 + 44 : (y1 + tip) / 2;
        return {
            key,
            color,
            width: 2,
            d: `M${x1},${y1} C${x1},${mid} ${x2},${mid} ${x2},${tip - down * 6}`,
            head: `M${x2},${tip} L${x2 - 4.5},${tip - down * 8} L${x2 + 4.5},${tip - down * 8} Z`,
        };
    });

    // The links and the Today line leave a gap where a title stands.
    const gapsId = `projectmap-gaps-${useId().replace(/\W/g, "")}`;
    const names: NameAt[] = [...labels.entries()].flatMap(([id, p]) =>
        move?.taskId === id
            ? []
            : [
                  {
                      key: id,
                      x: p.x + xOfTask(id) - xOfDay(axis, map.stopByTaskId.get(id)!.day),
                      y: labelY(yOfTask(id), p.side, p.level),
                      text: p.i.text,
                  },
              ]
    );
    const gaps = `url(#${gapsId})`;

    // Mondays, thinned where their dates would run into each other.
    const ticks: number[] = [];
    let last = -Infinity;
    for (let d = mondayOf(axis.firstDay + 6); d <= view.lastDay; d += 7) {
        const need = labelWidth(words.date(isoOfDay(d))) + 4;
        if ((d - last) * axis.dayPx < need) continue;
        ticks.push(d);
        last = d;
    }
    // A date that would run under the word "Today" is left out.
    const today = t.tasks.diagram.lineMap.today;

    const touched = useRef(false);
    const cardRow = card.cardId != null ? rowById.get(card.cardId) : undefined;
    const cardBox = () => {
        if (move || startMove || !cardRow || !map.stopByTaskId.has(cardRow.taskId)) return null;
        const y = yOfTask(cardRow.taskId);
        const place = labels.get(cardRow.taskId);
        const ly = place ? labelY(y, place.side, place.level) : y;
        const top = Math.min(y - 12, ly - 11);
        return {
            left: (xOfTask(cardRow.taskId) - 12) * zoom,
            top: top * zoom,
            width: 24 * zoom,
            height: (Math.max(y + 12, ly + 4) - top) * zoom,
        };
    };
    const box = cardBox();

    const stop = (row: MilestoneRow) => {
        const id = row.taskId;
        const cx = xOfTask(id);
        const cy = yOfTask(id);
        const place = labels.get(id);
        const movable = canMove(id);
        // A title goes along with its dot.
        const shift = cx - xOfDay(axis, map.stopByTaskId.get(id)!.day);
        return (
            <g
                key={id}
                aria-describedby={movable ? hintId : undefined}
                aria-keyshortcuts={movable ? "Shift+ArrowLeft Shift+ArrowRight" : undefined}
                aria-label={words.stopName(row)}
                data-stop={id}
                role="button"
                tabIndex={0}
                onBlur={() => {
                    card.hide();
                    mover.onBlur();
                }}
                onClick={() => {
                    if (mover.swallowed()) return;
                    // A finger has no hover: the first tap shows the card, the next opens.
                    if (touched.current && card.cardId !== id) card.show(id);
                    else shared.open(id);
                    touched.current = false;
                }}
                onFocus={(e) => {
                    if (e.currentTarget.matches(":focus-visible")) card.show(id);
                }}
                onKeyDown={(e) => {
                    if (mover.onKey(e, id, rtl)) {
                        card.hide();
                    } else if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        shared.open(id);
                    } else if (e.key === "Escape" && card.cardId != null) {
                        e.preventDefault();
                        e.stopPropagation();
                        card.hide();
                    }
                }}
                onPointerDown={(e) => {
                    touched.current = e.pointerType !== "mouse";
                    if (!movable || !svgRef.current) return;
                    mover.press(e, id, trackOf(svgRef.current), () => card.show(id));
                }}
                onPointerEnter={(e) => {
                    if (e.pointerType === "mouse" && !move) card.hover(id);
                }}
                onPointerLeave={(e) => {
                    if (e.pointerType === "mouse") card.leave();
                }}
            >
                <circle
                    className="ring"
                    cx={cx}
                    cy={cy}
                    fill="none"
                    opacity={0}
                    r={R + 5}
                    strokeWidth={3}
                />
                <circle cx={cx} cy={cy} fill="transparent" r={R + 8} />
                <VerdictDot
                    cx={cx}
                    cy={cy}
                    dashed={row.dueFrom === "sprint"}
                    r={R}
                    verdict={row.verdict}
                />
                {place && move?.taskId !== id && (
                    <text
                        fill={g.text.primary}
                        fontSize={11}
                        fontWeight={500}
                        paintOrder="stroke"
                        stroke={g.surface.default}
                        strokeLinejoin="round"
                        strokeWidth={3}
                        textAnchor="middle"
                        x={place.x + shift}
                        y={labelY(cy, place.side, place.level)}
                    >
                        {place.i.text}
                    </text>
                )}
            </g>
        );
    };

    return (
        <Box sx={{ overflowX: "auto", overflowY: "hidden" }} data-project-map-scroll>
            <Box
                ref={(el: HTMLDivElement | null) => {
                    const dots = mover.keepStill(el);
                    const starts = startMover.keepStill(el);
                    return () => {
                        dots?.();
                        starts?.();
                    };
                }}
                sx={{ position: "relative", width: "max-content" }}
            >
                <Box
                    ref={svgRef}
                    aria-label={words.text.mapLabel}
                    component="svg"
                    role="group"
                    style={{ width: view.width * zoom, height: height * zoom }}
                    viewBox={`0 0 ${view.width} ${height}`}
                    sx={{
                        display: "block",
                        "& g[data-stop]": { outline: "none", cursor: "pointer" },
                        userSelect: "none",
                        WebkitTouchCallout: "none",
                        ...(move?.by === "pointer"
                            ? { "&, & g[data-stop]": { cursor: "ew-resize" } }
                            : {}),
                        "& g[data-stop]:focus-visible .ring": { stroke: g.focus, opacity: 1 },
                        "& [data-start-handle]": { outline: "none" },
                        "& [data-start-handle]:focus-visible .start-hit": {
                            stroke: g.focus,
                            strokeWidth: 2,
                        },
                        "& text": { fontFamily: "inherit" },
                    }}
                >
                    <NameGaps height={height} id={gapsId} names={names} width={view.width} />
                    <g aria-hidden="true">
                        <g mask={gaps}>
                            {ticks.map((d) => (
                                <line
                                    key={d}
                                    stroke={g.border.subtle}
                                    x1={x(d)}
                                    x2={x(d)}
                                    y1={AXIS_HEIGHT - 6}
                                    y2={height}
                                />
                            ))}
                        </g>
                        {ticks.map(
                            (d) =>
                                Math.abs(d - todayDay) * axis.dayPx >
                                    (labelWidth(today) + labelWidth(words.date(isoOfDay(d)))) /
                                        2 && (
                                    <text
                                        key={d}
                                        fill={g.text.secondary}
                                        fontSize={11}
                                        textAnchor="middle"
                                        x={x(d)}
                                        y={AXIS_HEIGHT - 12}
                                    >
                                        {words.date(isoOfDay(d))}
                                    </text>
                                )
                        )}
                        <g mask={gaps}>
                            <line
                                stroke={g.accent.solid}
                                strokeDasharray="4 3"
                                strokeWidth={1.5}
                                x1={x(todayDay)}
                                x2={x(todayDay)}
                                y1={AXIS_HEIGHT - 6}
                                y2={height}
                            />
                        </g>
                        <text
                            data-testid="project-line-map-today"
                            fill={g.accent.text}
                            fontSize={11}
                            fontWeight={600}
                            textAnchor="middle"
                            x={x(todayDay)}
                            y={AXIS_HEIGHT - 12}
                        >
                            {today}
                        </text>
                        <g mask={gaps}>
                            {paths.map((p) => (
                                <path
                                    key={p.key}
                                    d={p.d}
                                    data-link={p.key}
                                    fill="none"
                                    stroke={p.color}
                                    strokeLinecap="round"
                                    strokeWidth={p.width}
                                />
                            ))}
                        </g>
                    </g>
                    {startMove && map.stopByTaskId.has(startMove.taskId) && (
                        <MoveMark
                            fromX={x(startMove.from)}
                            height={height}
                            landX={x(startMove.day)}
                            r={R}
                            width={view.width}
                            x={x(startAt ?? startMove.day)}
                            y={yOfTask(startMove.taskId)}
                            date={fmt(t.tasks.diagram.lineMap.startMark, {
                                date: words.date(isoOfDay(startMove.day)),
                            })}
                        />
                    )}
                    {move && map.stopByTaskId.has(move.taskId) && (
                        <MoveMark
                            fromX={x(move.from)}
                            height={height}
                            landX={x(move.day)}
                            r={R}
                            width={view.width}
                            x={xOfTask(move.taskId)}
                            y={yOfTask(move.taskId)}
                            date={fmt(t.tasks.diagram.lineMap.dueMark, {
                                date: words.date(isoOfDay(move.day)),
                            })}
                        />
                    )}
                    {/* From a milestone's start to its date: its span, only where one is set. A
                        broad soft band, so it is not read as a link. */}
                    {model.onMap.map((row) => {
                        const inHand = startMove?.taskId === row.taskId;
                        if (!row.savedStart && !inHand) return null;
                        const from = inHand ? (startAt ?? startMove.day) : startDayOfRow(row)!;
                        const to = dayFor(row.taskId);
                        if (from >= to) return null;
                        return (
                            <line
                                key={row.taskId}
                                data-span={row.taskId}
                                opacity={0.3}
                                pointerEvents="none"
                                stroke={g.text.tertiary}
                                strokeLinecap="round"
                                strokeWidth={10}
                                x1={x(from)}
                                x2={x(to)}
                                y1={yOfTask(row.taskId)}
                                y2={yOfTask(row.taskId)}
                            />
                        );
                    })}
                    {model.onMap.map(stop)}
                    {model.onMap.map((row) => {
                        const inHand = startMove?.taskId === row.taskId;
                        const day = inHand ? (startAt ?? startMove.day) : startDayOfRow(row);
                        const saved = !!row.savedStart || inHand;
                        const movable = canMove(row.taskId);
                        if (day == null || (!movable && !saved)) return null;
                        return (
                            <StartHandle
                                key={row.taskId}
                                hintId={`${hintId}-start`}
                                saved={saved}
                                taskId={row.taskId}
                                tip={t.tasks.diagram.lineMap.startDrag}
                                x={startHandleX(x(day), xOfTask(row.taskId), rtl)}
                                y={yOfTask(row.taskId)}
                                label={`${fmt(t.tasks.diagram.lineMap.startMark, {
                                    date: words.date(isoOfDay(Math.round(day))),
                                })}, ${row.displayId ?? row.title ?? ""}`}
                                reach={startReach(
                                    Math.abs(
                                        xOfTask(row.taskId) -
                                            startHandleX(x(day), xOfTask(row.taskId), rtl)
                                    )
                                )}
                                onBlur={startMover.onBlur}
                                onKeyDown={(e) => void startMover.onKey(e, row.taskId, rtl)}
                                onPress={
                                    movable
                                        ? (e) => {
                                              if (!svgRef.current) return;
                                              card.hide();
                                              startMover.press(
                                                  e,
                                                  row.taskId,
                                                  trackOf(svgRef.current)
                                              );
                                          }
                                        : undefined
                                }
                            />
                        );
                    })}
                    <g aria-hidden="true" pointerEvents="none">
                        {paths.map((p) => (
                            <path key={p.key} d={p.head} fill={p.color} />
                        ))}
                    </g>
                </Box>
                {box && cardRow && (
                    <StopCard
                        key={cardRow.taskId}
                        box={box}
                        task={shared.cardOf(cardRow)}
                        onEnter={card.keep}
                        onLeave={card.leave}
                    />
                )}
            </Box>
        </Box>
    );
};
