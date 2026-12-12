import { useMemo, useRef } from "react";
import { Box } from "@mui/joy";

import { useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { g } from "../../../../../theme/tokens";
import {
    AXIS_HEIGHT,
    buildAxis,
    fitLabel,
    isoOfDay,
    LABEL_LINE_PX,
    labelWidth,
    mondayOf,
    placeLabels,
    rowBands,
    xOfDay,
} from "../../utils/lineMapGeometry";
import type { MilestoneRow } from "../../utils/milestoneVerdict";
import { StopCard } from "../lineMap/StopCard";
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
    width,
    rtl,
    todayIso,
    shared,
}: {
    model: ProjectMapModel;
    width: number;
    rtl: boolean;
    todayIso: string;
    shared: ProjectMapShared;
}) => {
    const { t } = useTranslation(withTasks);
    const { map, links, rowById } = model;
    const { card, words } = shared;
    const todayDay = Math.round(Date.parse(`${todayIso}T00:00:00Z`) / 86_400_000);
    const axis = useMemo(
        () => buildAxis(map, map.lines.length, todayDay, width, rtl, null, WEEK_DAY_PX),
        [map, todayDay, width, rtl]
    );
    const x = (day: number) => xOfDay(axis, day);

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
        const inputs = map.stops.map((s) => ({
            taskId: s.taskId,
            row: map.lines[s.line].row,
            x: xOfDay(axis, s.day),
            text: fitLabel(
                rowById.get(s.taskId)?.title || rowById.get(s.taskId)?.displayId || "",
                TITLE_MAX_PX
            ),
            prefer: under.has(s.taskId) ? ("below" as const) : ("above" as const),
        }));
        const placed = placeLabels(inputs, axis.width);
        const bands = rowBands(map.rowCount, inputs, placed);
        return {
            labels: new Map(inputs.map((i) => [i.taskId, { ...placed.get(i.taskId)!, i }])),
            ...bands,
        };
    }, [map, links, axis, rowById]);
    const yOfTask = (taskId: number) => lineY[map.lines[map.stopByTaskId.get(taskId)!.line].row];
    const xOfTask = (taskId: number) => x(map.stopByTaskId.get(taskId)!.day);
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

    // Mondays, thinned where their dates would run into each other.
    const ticks: number[] = [];
    let last = -Infinity;
    for (let d = mondayOf(axis.firstDay + 6); d <= axis.lastDay; d += 7) {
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
        if (!cardRow || !map.stopByTaskId.has(cardRow.taskId)) return null;
        const y = yOfTask(cardRow.taskId);
        const place = labels.get(cardRow.taskId);
        const ly = place ? labelY(y, place.side, place.level) : y;
        const top = Math.min(y - 12, ly - 11);
        return {
            left: xOfTask(cardRow.taskId) - 12,
            top,
            width: 24,
            height: Math.max(y + 12, ly + 4) - top,
        };
    };
    const box = cardBox();

    const stop = (row: MilestoneRow) => {
        const id = row.taskId;
        const cx = xOfTask(id);
        const cy = yOfTask(id);
        const place = labels.get(id);
        return (
            <g
                key={id}
                aria-label={words.stopName(row)}
                data-stop={id}
                role="button"
                tabIndex={0}
                onBlur={card.hide}
                onClick={() => {
                    // A finger has no hover: the first tap shows the card, the next opens.
                    if (touched.current && card.cardId !== id) card.show(id);
                    else shared.open(id);
                    touched.current = false;
                }}
                onFocus={(e) => {
                    if (e.currentTarget.matches(":focus-visible")) card.show(id);
                }}
                onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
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
                }}
                onPointerEnter={(e) => {
                    if (e.pointerType === "mouse") card.hover(id);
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
                {place && (
                    <text
                        fill={g.text.primary}
                        fontSize={11}
                        fontWeight={500}
                        paintOrder="stroke"
                        stroke={g.surface.default}
                        strokeLinejoin="round"
                        strokeWidth={3}
                        textAnchor="middle"
                        x={place.x}
                        y={labelY(cy, place.side, place.level)}
                    >
                        {place.i.text}
                    </text>
                )}
            </g>
        );
    };

    return (
        <Box sx={{ overflowX: "auto", overflowY: "hidden" }}>
            <Box sx={{ position: "relative", width: "max-content" }}>
                <Box
                    aria-label={words.text.mapLabel}
                    component="svg"
                    role="group"
                    style={{ width: axis.width, height }}
                    viewBox={`0 0 ${axis.width} ${height}`}
                    sx={{
                        display: "block",
                        "& g[data-stop]": { outline: "none", cursor: "pointer" },
                        "& g[data-stop]:focus-visible .ring": { stroke: g.focus, opacity: 1 },
                        "& text": { fontFamily: "inherit" },
                    }}
                >
                    <g aria-hidden="true">
                        {ticks.map((d) => (
                            <g key={d}>
                                <line
                                    stroke={g.border.subtle}
                                    x1={x(d)}
                                    x2={x(d)}
                                    y1={AXIS_HEIGHT - 6}
                                    y2={height}
                                />
                                {Math.abs(d - todayDay) * axis.dayPx >
                                    (labelWidth(today) + labelWidth(words.date(isoOfDay(d)))) /
                                        2 && (
                                    <text
                                        fill={g.text.secondary}
                                        fontSize={11}
                                        textAnchor="middle"
                                        x={x(d)}
                                        y={AXIS_HEIGHT - 12}
                                    >
                                        {words.date(isoOfDay(d))}
                                    </text>
                                )}
                            </g>
                        ))}
                        <line
                            stroke={g.accent.solid}
                            strokeDasharray="4 3"
                            strokeWidth={1.5}
                            x1={x(todayDay)}
                            x2={x(todayDay)}
                            y1={AXIS_HEIGHT - 6}
                            y2={height}
                        />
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
                    {model.onMap.map(stop)}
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
