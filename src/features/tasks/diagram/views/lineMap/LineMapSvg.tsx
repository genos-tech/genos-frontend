import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Box } from "@mui/joy";

import { fmt, useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { g, textScale } from "../../../../../theme/tokens";
import { formatMonthDay } from "../../../../../utils/calendarDate";
import {
    AXIS_HEIGHT,
    buildAxis,
    dayAtPointer,
    drawnStartDay,
    fitLabel,
    growLabels,
    isoOfDay,
    LABEL_LINE_PX,
    labelWidth,
    mondayOf,
    PAD_X,
    placeLabels,
    placeMarks,
    rowBands,
    startHandleX,
    startReach,
    workStartDay,
    xOfDay,
} from "../../utils/lineMapGeometry";
import { isWorkingDay } from "../../utils/workingDays";
import { DueGrip, DueLabel } from "./DueHandle";
import { ArrowAction, HANDLE_R, LinkHandle, LinkPreview } from "./LineMapLinkUi";
import { DENSE_LINKS, useLineMapText, type LineMapModel } from "./lineMapModel";
import { plainPlus } from "./linkRules";
import { MoveMark } from "./MoveMark";
import { NameGaps, type NameAt } from "./NameGaps";
import { StartHandle } from "./StartHandle";
import { FinishFlag, StatusDot } from "./StatusDot";
import {
    gapWidth,
    LATE_COLOR,
    lineDash,
    lineOpacity,
    LOOK_COLOR,
    lookOf,
    workWidth,
} from "./statusLook";
import { StopCard, StopFacts } from "./StopCard";
import { useDotAt, type DotMoveApi, type DragTrack } from "./useDotMove";
import { useHotArrow } from "./useHotArrow";
import { useLinkDrag } from "./useLinkDrag";
import type { LinksApi } from "./useLinks";
import { useStopCard } from "./useStopCard";

const R = 8;
/** The handle sits beside the dot and above the line, clear of the next dot on it. */
const HANDLE_DX = 13;
const HANDLE_DY = 12;
/** A drag snaps to a dot this close. */
const SNAP = 18;

type Props = {
    model: LineMapModel;
    width: number;
    rtl: boolean;
    /** Opens the task's own modal over the map. */
    onOpen: (taskId: number) => void;
    mover: DotMoveApi;
    /** Moves the due date line; null where the date cannot be set from here (MIP-3178). */
    due: { taskId: number; mover: DotMoveApi } | null;
    /** The drag of the line in hand, also while `due` has nothing to take. */
    dueMover: DotMoveApi;
    /** Moves a task's start handle (MIP-3227). */
    startMover: DotMoveApi;
    /** The same for the milestone's (or root task's) own start; null where it cannot be set. */
    rootStart: { taskId: number; mover: DotMoveApi } | null;
    rootStartMover: DotMoveApi;
    /** The day its mark stands on, and whether that is a saved date. */
    rootStartDay: { day: number; saved: boolean } | null;
    canMove: (taskId: number) => boolean;
    /** What the chip over a moving dot says. */
    moveText: string;
    /** The id of the sentence that says how a date is changed from the keyboard. */
    hintId: string;
    links: LinksApi;
    canLink: (taskId: number) => boolean;
    /** Opens the picker of what a task waits on. */
    onAddWait: (taskId: number) => void;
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
 * Thick = days of work in the colour of the task's status, thin = time in between, red = past a
 * due date, faint tail = how late the line may end (MIP-3159). Plain SVG with design tokens. A dot can be dragged to another day, which sets its due date (MIP-3147).
 */
export const LineMapSvg = ({
    model,
    width: boxWidth,
    rtl,
    onOpen,
    mover,
    due,
    dueMover,
    startMover,
    rootStart,
    rootStartMover,
    rootStartDay,
    canMove,
    moveText,
    hintId,
    links: linking,
    canLink,
    onAddWait,
}: Props) => {
    const { locale } = useTranslation(withTasks);
    // The map is laid out as at the default text size and drawn `zoom` times as large, words and
    // all (MIP-4117). Inside the SVG everything is in layout units; what lies over it is not.
    const zoom = textScale();
    // Whole units, down: rounded up, a map that fits would still scroll by a pixel.
    const width = Math.floor(boxWidth / zoom);
    const { text, nameOf, waitsText } = useLineMapText();
    const { map, visibleCount, info, critical, criticalLinks } = model;
    const decidingId = model.facts.deciding?.task.taskId;
    // The stop whose card shows: the one under the pointer, the keyboard focus or a held finger.
    // Its chain stays strong and the rest fades.
    const { cardId, show, hover, leave, keep, hide, leaveFor, cameBack, moveOn, blurred } =
        useStopCard();
    const chain = cardId != null && info.has(cardId) ? model.chainOf(cardId) : null;
    const todayDay = map.axis === "epochDay" ? epochOf(model.todayIso) : null;
    const dueDay = map.axis === "epochDay" && model.deadline ? epochOf(model.deadline.iso) : null;
    const startMarkDay = map.axis === "epochDay" ? (rootStartDay?.day ?? null) : null;
    const axis = useMemo(
        () => buildAxis(map, visibleCount, todayDay, width, rtl, dueDay, undefined, startMarkDay),
        [map, visibleCount, todayDay, width, rtl, dueDay, startMarkDay]
    );
    const lines = map.lines.slice(0, visibleCount);
    const rowCount = lines.reduce((m, l) => Math.max(m, l.row + 1), 1);
    // While a dot moves, stops are drawn where the preview puts them, and the map grows to the
    // later side when one goes past its end. Rows and titles stay where they were.
    const { move } = mover;
    const at = useDotAt(mover);
    const startMove = startMover.move;
    const startAt = useDotAt(startMover);
    const dayFor = (taskId: number, day: number) => {
        if (!move && !startMove) return day;
        // The dot in hand is drawn under the pointer, between two days if it is there.
        if (taskId === move?.taskId) return at ?? move.day;
        const end = info.get(taskId)?.scheduled.end;
        return end ? epochOf(end) : day;
    };
    // It does not shrink again before the drop: that would pull the map from under the pointer.
    const dueAt = useDotAt(dueMover);
    // Both drags of the map hold the page still under a finger.
    const keepDots = mover.keepStill;
    const keepStarts = startMover.keepStill;
    const keepDue = dueMover.keepStill;
    const keepRootStart = rootStartMover.keepStill;
    const keepStill = useCallback(
        (el: Element | null) => {
            const holds = [keepDots, keepStarts, keepDue, keepRootStart].map((keep) => keep(el));
            return () => holds.forEach((release) => release?.());
        },
        [keepDots, keepStarts, keepDue, keepRootStart]
    );
    const keepMarks = useCallback(
        (el: Element | null) => {
            const holds = [keepDue, keepRootStart].map((keep) => keep(el));
            return () => holds.forEach((release) => release?.());
        },
        [keepDue, keepRootStart]
    );
    const grownTo = useRef(0);
    grownTo.current =
        move || startMove || dueMover.move
            ? Math.max(
                  grownTo.current,
                  ...map.stops.map((s) => Math.ceil(dayFor(s.taskId, s.day)) + 2),
                  // Room for the words past the line.
                  Math.ceil(dueAt ?? dueMover.move?.day ?? 0) + 3
              )
            : 0;
    const lastDay = Math.max(axis.lastDay, grownTo.current);
    const view =
        lastDay === axis.lastDay
            ? axis
            : {
                  ...axis,
                  lastDay,
                  width: Math.ceil((lastDay - axis.firstDay) * axis.dayPx + PAD_X * 2),
              };
    const x = (day: number) => xOfDay(view, day);
    // The due line: under the pointer while it is dragged, else on its day. What lies past it
    // turns red as it goes.
    const dueMove = dueMover.move;
    const dueShown = dueAt ?? dueMove?.day ?? dueDay;
    const rootStartAt = useDotAt(rootStartMover);
    const rootStartMove = rootStartMover.move;
    const startShown = rootStartAt ?? rootStartMove?.day ?? startMarkDay;
    // What a held dot is measured against is what is on the screen now. A map drawn anew under
    // the pointer (it grew, the window or the data changed) has the dot follow again.
    const viewRef = useRef(view);
    viewRef.current = view;
    const { refollow } = mover;
    const refollowDue = dueMover.refollow;
    const refollowStart = startMover.refollow;
    const refollowRootStart = rootStartMover.refollow;
    useLayoutEffect(() => {
        refollow();
        refollowDue();
        refollowStart();
        refollowRootStart();
    }, [refollow, refollowDue, refollowStart, refollowRootStart, axis, view.width]);
    const dim = (id: number) => (chain && !chain.has(id) ? DIM : 1);
    const dateLabel = (day: number) => formatMonthDay(isoOfDay(day), locale) ?? "";

    // Labels: the tightest line first, each on the first free place of its row. A row is as tall
    // as its labels need.
    const { labels, froms, lineY, height } = useMemo(() => {
        const inputs = lines.flatMap((line) =>
            map.stops
                .filter((s) => s.line === line.index)
                .map((s) => {
                    const full = info.get(s.taskId)?.title || info.get(s.taskId)?.displayId || "";
                    return {
                        taskId: s.taskId,
                        row: line.row,
                        x: xOfDay(axis, s.day),
                        text: fitLabel(full),
                        full,
                        prefer: s.labelSide,
                    };
                })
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
        const grown = growLabels(all, placed, axis.width);
        return {
            labels: new Map(
                inputs.map((i) => {
                    const p = grown.get(i.taskId)!;
                    return [i.taskId, { ...p, i: { ...i, text: p.text } }];
                })
            ),
            froms: outside.map((i) => ({ ...placed.get(i.taskId)!, i })),
            lineY: bands.lineY,
            height: bands.height,
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [map, visibleCount, axis, info]);
    const yOf = (row: number) => lineY[row];
    const labelY = (y: number, side: "above" | "below", level: number) =>
        side === "above" ? y - 19 - level * LABEL_LINE_PX : y + 27 + level * LABEL_LINE_PX;

    // Where the names stand now: the lines behind them leave a gap there. A name moves with its
    // dot, and the one of the dot in hand is not drawn.
    const gapsId = `linemap-gaps-${useId().replace(/\W/g, "")}`;
    const shiftOf = (taskId: number) => {
        const day = map.stopByTaskId.get(taskId)!.day;
        return x(dayFor(taskId, day)) - xOfDay(axis, day);
    };
    const names: NameAt[] = [
        ...[...labels.entries()].flatMap(([id, p]) =>
            move?.taskId === id
                ? []
                : [
                      {
                          key: id,
                          x: p.x + shiftOf(id),
                          y: labelY(yOf(p.i.row), p.side, p.level),
                          text: p.i.text,
                      },
                  ]
        ),
        ...froms.map((p) => ({
            key: p.i.taskId,
            x: p.x + shiftOf(-p.i.taskId),
            y: labelY(yOf(p.i.row), p.side, p.level),
            text: p.i.text,
        })),
    ];
    const gaps = `url(#${gapsId})`;

    // The links between lines, each as a curve that arrives from above or below its task, so it
    // never lies along the line it leaves or the one it joins. Thicker on the chain that sets the
    // end date; with a task picked, accent on its chain. The rest fade when there are many.
    const faded = map.links.length > DENSE_LINKS ? 0.25 : 0.7;
    const links = map.links
        .filter((l) => l.fromLine < visibleCount && l.toLine < visibleCount)
        .flatMap((l) => {
            const a = map.stopByTaskId.get(l.fromTaskId);
            const b = map.stopByTaskId.get(l.toTaskId);
            if (!a || !b) return [];
            const x1 = x(dayFor(a.taskId, a.day));
            const x2 = x(dayFor(b.taskId, b.day));
            const y1 = yOf(map.lines[a.line].row);
            const y2 = yOf(map.lines[b.line].row);
            // 1 when the curve comes down onto the task, -1 when it comes up.
            const down = y2 >= y1 ? 1 : -1;
            const tip = y2 - down * (R + 1);
            const mid = y1 === y2 ? y1 - 34 : (y1 + tip) / 2;
            const picked = !!chain && chain.has(l.fromTaskId) && chain.has(l.toTaskId);
            const key = `${l.fromTaskId}-${l.toTaskId}`;
            const main = !chain && criticalLinks.has(key);
            return [
                {
                    key,
                    first: l.fromTaskId,
                    waiting: l.toTaskId,
                    // The middle of the curve.
                    at: { x: (x1 + x2) / 2, y: (y1 + 6 * mid + tip) / 8 },
                    d: `M${x1},${y1} C${x1},${mid} ${x2},${mid} ${x2},${tip}`,
                    head: `M${x2},${tip} L${x2 - 3.5},${tip - down * 6} L${x2 + 3.5},${tip - down * 6} Z`,
                    color: picked ? g.accent.solid : main ? g.text.secondary : g.text.tertiary,
                    width: main ? 3.5 : picked ? 2.25 : 1.25,
                    opacity: chain ? (picked ? 1 : 0.1) : main ? 1 : faded,
                    top: picked || main,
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

    const svgRef = useRef<SVGSVGElement | null>(null);
    const trackOf = (svg: SVGSVGElement): DragTrack => {
        const scroller = svg.closest<HTMLElement>("[data-linemap-scroll]");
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

    const cardStop = cardId != null ? map.stopByTaskId.get(cardId) : undefined;
    const cardTask = cardId != null ? info.get(cardId) : undefined;
    // Linking two tasks (MIP-3148): the handle of the stop under the pointer or the focus, the
    // line dragged from it, and the × of the arrow under the pointer.
    const handle = useStopCard();
    const { drag, held, press: pressLink, cancel: cancelLink } = useLinkDrag();
    const arrow = useHotArrow();
    const pointOf = (taskId: number) => {
        const stop = map.stopByTaskId.get(taskId);
        if (!stop || stop.line >= visibleCount) return null;
        return { x: x(dayFor(taskId, stop.day)), y: yOf(map.lines[stop.line].row) };
    };
    /** The task whose dot or title is at a point of the map. */
    const taskAt = (px: number, py: number): number | null => {
        let best: number | null = null;
        let bestDist = SNAP;
        for (const s of map.stops) {
            const at = pointOf(s.taskId);
            if (!at) continue;
            const d = Math.hypot(at.x - px, at.y - py);
            if (d <= bestDist) {
                best = s.taskId;
                bestDist = d;
            }
        }
        if (best != null) return best;
        for (const [id, p] of labels) {
            const half = labelWidth(p.i.text) / 2;
            const ly = labelY(yOf(p.i.row), p.side, p.level) - 4;
            if (Math.abs(px - p.x) <= half && Math.abs(py - ly) <= LABEL_LINE_PX / 2) return id;
        }
        return null;
    };
    // A save landing mid-drag lays the map out again: the drag asks the map as it is now.
    const taskAtNow = useRef(taskAt);
    taskAtNow.current = taskAt;
    const startLink = (e: React.PointerEvent, from: number) => {
        if (!svgRef.current) return;
        hide();
        pressLink(e, from, {
            surface: svgRef.current,
            taskAt: (px, py) => taskAtNow.current(px, py),
            onDrop: (first, waiting) => void linking.add(first, waiting),
            // It went along with the pointer, so its "pointer left" may never come.
            onEnd: handle.hide,
        });
    };
    useEffect(() => {
        if (drag && !info.has(drag.from)) cancelLink();
    }, [drag, info, cancelLink]);
    // The handle stays from the press to the drop, whatever the pointer left or entered since,
    // and is carried at the end of the line (MIP-3173).
    const handleId = move || startMove ? null : (held ?? handle.cardId);
    const handlePoint = (): { x: number; y: number } | null => {
        if (handleId == null || !canLink(handleId)) return null;
        const dot = pointOf(handleId);
        if (!dot) return null;
        if (!drag) return { x: dot.x + (rtl ? -HANDLE_DX : HANDLE_DX), y: dot.y - HANDLE_DY };
        // Kept inside the map: past its edge it would make the map scroll on and on.
        return {
            x: Math.max(HANDLE_R, Math.min(drag.x, view.width - HANDLE_R)),
            y: Math.max(HANDLE_R, Math.min(drag.y, height - HANDLE_R)),
        };
    };
    const handleAt = handlePoint();

    /** The preview line of the drag in hand. */
    const preview = () => {
        if (!drag) return null;
        const start = pointOf(drag.from);
        if (!start) return null;
        const to = drag.to != null && canLink(drag.to) ? drag.to : null;
        const target = to != null ? pointOf(to) : null;
        const why = to != null ? linking.reason(drag.from, to) : "";
        const label =
            why ||
            (to != null
                ? fmt(text.linkPreview, linking.names(drag.from, to))
                : fmt(text.linkHint, { first: linking.names(drag.from, drag.from).first }));
        return (
            <LinkPreview
                from={start}
                height={height}
                label={label}
                r={R}
                refused={!!why}
                width={view.width}
                to={
                    target
                        ? { ...target, snapped: true }
                        : { x: drag.x, y: drag.y, snapped: false }
                }
            />
        );
    };

    // Every arrow and every step of a line, to hover: (first) -> (waiting) and where its × goes.
    const arrows = [
        ...links.map((l) => ({
            key: l.key,
            first: l.first,
            waiting: l.waiting,
            d: l.d,
            at: l.at,
        })),
        ...(map.axis === "epochDay" ? lines : []).flatMap((line) =>
            line.taskIds.slice(1).flatMap((waiting, i) => {
                const first = line.taskIds[i];
                const a = pointOf(first);
                const b = pointOf(waiting);
                if (!a || !b) return [];
                // Close dots leave no room on the line: the × stands above it.
                const lift = Math.abs(b.x - a.x) < 44 ? 14 : 0;
                return [
                    {
                        key: `${first}-${waiting}`,
                        first,
                        waiting,
                        d: `M${a.x},${a.y} L${b.x},${b.y}`,
                        at: { x: (a.x + b.x) / 2, y: a.y - lift },
                    },
                ];
            })
        ),
    ];
    // Nothing shows on an archived project's arrow.
    const hotArrow =
        !drag && !move && !startMove
            ? arrows.find((a) => a.key === arrow.hot && canLink(a.first) && canLink(a.waiting))
            : undefined;
    const hotAction = () => {
        if (!hotArrow) return null;
        const { first, waiting } = hotArrow;
        const direct = linking.removable(first, waiting) != null;
        return (
            <ArrowAction
                ariaLabel={fmt(text.removeLinkOf, linking.names(first, waiting))}
                tip={direct ? text.removeLink : text.linkInherited}
                x={hotArrow.at.x * zoom}
                y={hotArrow.at.y * zoom}
                onEnter={arrow.keep}
                onLeave={arrow.leave}
                onRemove={
                    direct
                        ? () => {
                              // The × leaves with its arrow, so no "pointer left" follows.
                              arrow.clear();
                              void linking.remove(first, waiting);
                          }
                        : undefined
                }
            />
        );
    };

    // The box the card stands beside: the dot, its handle and its title together.
    const cardBox = () => {
        if (move || startMove || drag) return null;
        if (!cardStop || cardStop.line >= visibleCount) return null;
        const y = yOf(map.lines[cardStop.line].row);
        const place = labels.get(cardStop.taskId);
        const ly = place ? labelY(y, place.side, place.level) : y;
        const top = Math.min(y - 12, ly - 11);
        return {
            left: (x(cardStop.day) - HANDLE_DX - 11) * zoom,
            top: Math.min(top, y - HANDLE_DY - 11) * zoom,
            width: (HANDLE_DX + 11) * 2 * zoom,
            height: (Math.max(y + 12, ly + 4) - Math.min(top, y - HANDLE_DY - 11)) * zoom,
        };
    };
    const card = cardBox();

    const dueIso = dueMove ? isoOfDay(dueMove.day) : model.deadline?.iso;
    const dueText = model.deadline
        ? fmt(model.deadline.kind === "due" ? text.dueMark : text.sprintMark, {
              date: formatMonthDay(dueIso!, locale) ?? dueIso!,
          })
        : "";
    const pressDue = (e: React.PointerEvent) => {
        if (due && svgRef.current) due.mover.press(e, due.taskId, trackOf(svgRef.current));
    };
    const pressRootStart = (e: React.PointerEvent) => {
        if (rootStart && svgRef.current)
            rootStart.mover.press(e, rootStart.taskId, trackOf(svgRef.current));
    };
    const marks =
        todayDay != null && dueDay != null
            ? placeMarks(
                  { x: x(todayDay), width: labelWidth(text.today) },
                  { x: x(dueShown!), width: labelWidth(dueText) },
                  view.width,
                  rtl
              )
            : null;

    const startSaved = !!rootStartDay?.saved || !!rootStartMove;
    const startText =
        startShown != null && startSaved
            ? fmt(text.startMark, {
                  date: dateLabel(rootStartMove?.day ?? startMarkDay ?? startShown),
              })
            : "";
    // Its words step aside from Today's and the due date's, on the side they have room.
    const startLabelX = (() => {
        if (!startText || startShown == null) return 0;
        const half = labelWidth(startText) / 2;
        let at = x(startShown);
        const others = [
            ...(todayDay != null
                ? [{ x: marks?.today ?? x(todayDay), width: labelWidth(text.today) }]
                : []),
            ...(dueDay != null
                ? [{ x: marks?.due ?? x(dueShown!), width: labelWidth(dueText) + 14 }]
                : []),
        ].sort((a, b) => b.x - a.x);
        for (const other of others) {
            const gap = half + other.width / 2 + 8;
            if (Math.abs(at - other.x) < gap) at = other.x - gap;
        }
        if (at < half + 2) {
            at = Math.max(half + 2, x(startShown));
            for (const other of [...others].reverse()) {
                const gap = half + other.width / 2 + 8;
                if (Math.abs(at - other.x) < gap) at = other.x + gap;
            }
        }
        return Math.min(at, view.width - half - 2);
    })();

    // Arrow keys: along a line (in reading order), or to the nearest stop of the line above/below.
    const stopsBy = useMemo(
        () => map.stops.filter((s) => s.line < visibleCount),
        [map.stops, visibleCount]
    );
    const walk = (from: number, key: string): number | null => {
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
    const [lastId, setLastId] = useState<number | null>(null);
    const open = (id: number) => {
        leaveFor(id);
        handle.hide();
        onOpen(id);
    };
    /** A finger held still on a dot: what a mouse gets by hovering it. */
    const hold = (id: number) => {
        show(id);
        handle.show(id);
    };
    const onKeyDown = (e: React.KeyboardEvent<SVGGElement>, id: number) => {
        moveOn();
        if (mover.onKey(e, id, rtl)) {
            hide();
            return;
        }
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            open(id);
        } else if (plainPlus(e) && canLink(id)) {
            // The card's "Add to Blocked by", which a keyboard cannot walk into.
            e.preventDefault();
            leaveFor(id);
            onAddWait(id);
        } else if (e.key === "Escape" && cardId != null) {
            // Closes the card: the dialog around the map stays open.
            e.preventDefault();
            e.stopPropagation();
            hide();
        } else if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
            const next = walk(id, e.key);
            e.preventDefault();
            if (next != null)
                (
                    e.currentTarget.ownerSVGElement?.querySelector(
                        `[data-stop="${next}"]`
                    ) as SVGGElement | null
                )?.focus();
        }
    };
    // One stop is in the Tab order: the one last focused.
    const tabStop = stopsBy.some((s) => s.taskId === lastId)
        ? lastId
        : (stopsBy[0]?.taskId ?? null);

    // Axis ticks.
    const ticks: Array<{ day: number; label: string; major: boolean }> = [];
    for (let d = axis.firstDay; d <= view.lastDay; d++) {
        if (map.axis !== "epochDay") break;
        const monday = d === mondayOf(d);
        if (axis.weekly) {
            if (monday) ticks.push({ day: d, label: dateLabel(d), major: true });
        } else if (monday || isWorkingDay(d, model.workingDays)) {
            // A Monday is dated even when it is a day off: it says which month the week is in.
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
                ref={keepMarks}
                component="svg"
                viewBox={`0 0 ${view.width} ${AXIS_HEIGHT}`}
                style={{
                    width: view.width * zoom,
                    height: AXIS_HEIGHT * zoom,
                    marginBottom: -AXIS_HEIGHT * zoom,
                }}
                sx={{
                    display: "block",
                    position: "sticky",
                    top: 0,
                    zIndex: 1,
                    background: g.surface.default,
                    "& text": { fontFamily: "inherit" },
                    userSelect: "none",
                    WebkitTouchCallout: "none",
                    "& [data-due-handle], & [data-start-handle]": { outline: "none" },
                    "& [data-due-handle]:focus-visible .due-box, & [data-start-handle]:focus-visible .due-box":
                        {
                            stroke: g.focus,
                            strokeWidth: 2,
                        },
                }}
            >
                <g aria-hidden="true">
                    {shownTicks.map((tk) => (
                        <text
                            key={tk.day}
                            fill={g.text.secondary}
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
                        x2={view.width}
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
                </g>
                {dueDay != null && (
                    <DueLabel
                        editable={!!due}
                        hintId={hintId}
                        moving={!!dueMove}
                        text={dueText}
                        tip={text.dueDrag}
                        x={marks?.due ?? x(dueShown!)}
                        onBlur={dueMover.onBlur}
                        onPress={pressDue}
                        onKeyDown={(e) => {
                            if (due) due.mover.onKey(e, due.taskId, rtl);
                        }}
                    />
                )}
                {startText && (
                    <DueLabel
                        editable={!!rootStart}
                        hintId={`${hintId}-start`}
                        kind="start"
                        moving={!!rootStartMove}
                        text={startText}
                        tip={text.startDrag}
                        x={startLabelX}
                        onBlur={rootStartMover.onBlur}
                        onPress={pressRootStart}
                        onKeyDown={(e) => {
                            if (rootStart) rootStart.mover.onKey(e, rootStart.taskId, rtl);
                        }}
                    />
                )}
            </Box>
            <Box ref={keepStill} sx={{ position: "relative", width: "max-content" }}>
                <Box
                    ref={svgRef}
                    aria-label={text.ariaLabel}
                    component="svg"
                    role="group"
                    style={{ width: view.width * zoom, height: height * zoom }}
                    viewBox={`0 0 ${view.width} ${height}`}
                    sx={{
                        display: "block",
                        flexShrink: 0,
                        "& g[data-stop]": {
                            outline: "none",
                            cursor: "pointer",
                            // Kept clear of the sticky dates when scrolled to.
                            scrollMarginTop: `${(AXIS_HEIGHT + 8) * zoom}px`,
                        },
                        // No text selection or touch menu under a drag.
                        userSelect: "none",
                        WebkitTouchCallout: "none",
                        // One cursor for the whole drag, also over the other stops.
                        ...(move?.by === "pointer" || startMove?.by === "pointer"
                            ? {
                                  "&, & g[data-stop], & [data-dot], & [data-start-handle]": {
                                      cursor: "ew-resize",
                                  },
                              }
                            : {}),
                        "& [data-start-handle]": {
                            outline: "none",
                            scrollMarginTop: `${(AXIS_HEIGHT + 8) * zoom}px`,
                        },
                        "& [data-start-handle]:focus-visible .start-hit": {
                            stroke: g.focus,
                            strokeWidth: 2,
                        },
                        "& g[data-stop]:focus-visible .ring": {
                            stroke: g.focus,
                            strokeWidth: 3,
                            opacity: 1,
                        },
                        "& text": { fontFamily: "inherit" },
                    }}
                >
                    <NameGaps height={height} id={gapsId} names={names} width={view.width} />
                    {map.axis === "epochDay" &&
                        !axis.weekly &&
                        Array.from(
                            { length: view.lastDay - view.firstDay + 1 },
                            (_, i) => axis.firstDay + i
                        )
                            .filter((d) => !isWorkingDay(d, model.workingDays))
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
                            <g mask={gaps}>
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
                        </g>
                    )}
                    <g mask={gaps}>
                        {dueDay != null && (
                            <line
                                aria-hidden="true"
                                data-testid="due-mark"
                                stroke={g.text.primary}
                                strokeDasharray="4 3"
                                // On the same day as Today the two colours take turns.
                                strokeDashoffset={dueDay === todayDay ? 3.5 : 0}
                                strokeWidth={1.5}
                                x1={x(dueShown!)}
                                x2={x(dueShown!)}
                                y1={AXIS_HEIGHT - 2}
                                y2={height}
                            />
                        )}
                        {startMarkDay != null && startSaved && (
                            <line
                                aria-hidden="true"
                                data-testid="start-mark"
                                stroke={g.text.secondary}
                                strokeDasharray="1 4"
                                strokeLinecap="round"
                                strokeWidth={2}
                                x1={x(startShown!)}
                                x2={x(startShown!)}
                                y1={AXIS_HEIGHT - 2}
                                y2={height}
                            />
                        )}
                        {rootStartMove && (
                            <line
                                data-testid="start-landing"
                                pointerEvents="none"
                                stroke={g.accent.solid}
                                strokeWidth={1.5}
                                x1={x(rootStartMove.day)}
                                x2={x(rootStartMove.day)}
                                y1={AXIS_HEIGHT - 2}
                                y2={height}
                            />
                        )}
                        {/* Where a drop would put it. */}
                        {dueMove && (
                            <line
                                data-testid="due-landing"
                                pointerEvents="none"
                                stroke={g.accent.solid}
                                strokeWidth={1.5}
                                x1={x(dueMove.day)}
                                x2={x(dueMove.day)}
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
                    </g>
                    {lines.map((line) => {
                        const y = yOf(line.row);
                        const tasks = line.taskIds.map((id) => info.get(id)).filter((o) => !!o);
                        return (
                            <g key={line.index}>
                                {tasks.map((task, i) => {
                                    if (!task || map.axis !== "epochDay") return null;
                                    const s = task.scheduled;
                                    const endDay = epochOf(s.end ?? model.todayIso);
                                    const workStart = (end: number) =>
                                        s.savedStart
                                            ? Math.min(epochOf(s.savedStart), end)
                                            : workStartDay(
                                                  end,
                                                  s.effortDays,
                                                  Math.min(
                                                      epochOf(s.start ?? s.end ?? model.todayIso),
                                                      end
                                                  ),
                                                  model.workingDays
                                              );
                                    // Between two days, the work starts between their starts.
                                    const end = dayFor(task.taskId, endDay);
                                    const before = workStart(Math.floor(end));
                                    const after = workStart(Math.ceil(end));
                                    // A start in hand is under the pointer.
                                    const from =
                                        startMove?.taskId === task.taskId
                                            ? Math.min(startAt ?? startMove.day, end)
                                            : before + (after - before) * (end - Math.floor(end));
                                    // What lies past a due date is red: the task's own (a held
                                    // dot takes its new one along), or the map's.
                                    // Days it runs beside what it waits on: a halo behind the line.
                                    const overlap =
                                        s.overlapUntil != null
                                            ? Math.min(
                                                  Math.max(epochOf(s.overlapUntil), from),
                                                  end
                                              )
                                            : null;
                                    const own =
                                        task.dueDate && move?.taskId !== task.taskId
                                            ? epochOf(task.dueDate)
                                            : Infinity;
                                    const limit = task.done
                                        ? Infinity
                                        : Math.min(own, dueMove?.day ?? dueDay ?? Infinity);
                                    const cut = Math.min(Math.max(limit, from), end);
                                    const look = lookOf(task);
                                    const main = critical.has(task.taskId);
                                    const w = workWidth(main);
                                    const prev = i > 0 ? tasks[i - 1] : null;
                                    const px = prev
                                        ? x(
                                              dayFor(
                                                  prev.taskId,
                                                  epochOf(prev.scheduled.end ?? model.todayIso)
                                              )
                                          )
                                        : null;
                                    return (
                                        <g key={task.taskId} opacity={dim(task.taskId)}>
                                            {px != null && (
                                                <line
                                                    // The way out of a finished task is done too.
                                                    opacity={prev!.done ? lineOpacity("done") : 1}
                                                    x1={px}
                                                    x2={x(from)}
                                                    y1={y}
                                                    y2={y}
                                                    stroke={
                                                        prev!.done
                                                            ? LOOK_COLOR.done
                                                            : g.border.strong
                                                    }
                                                    strokeWidth={
                                                        prev!.done
                                                            ? workWidth(false)
                                                            : gapWidth(
                                                                  main &&
                                                                      critical.has(prev!.taskId)
                                                              )
                                                    }
                                                />
                                            )}
                                            {overlap != null && (
                                                <line
                                                    data-overlap={task.taskId}
                                                    opacity={0.35}
                                                    strokeLinecap="round"
                                                    strokeWidth={w + 9}
                                                    x1={x(from)}
                                                    x2={x(overlap)}
                                                    y1={y}
                                                    y2={y}
                                                    stroke={
                                                        s.pushed ? LATE_COLOR : LOOK_COLOR.waiting
                                                    }
                                                />
                                            )}
                                            {(
                                                [
                                                    [from, cut, LOOK_COLOR[look]],
                                                    [cut, end, LATE_COLOR],
                                                ] as const
                                            ).map(
                                                ([a, b, color]) =>
                                                    b > a && (
                                                        <line
                                                            key={color}
                                                            data-work={task.taskId}
                                                            opacity={lineOpacity(look)}
                                                            stroke={color}
                                                            strokeDasharray={lineDash(look, w)}
                                                            strokeLinecap="round"
                                                            strokeWidth={w}
                                                            x1={x(a)}
                                                            x2={x(b)}
                                                            y1={y}
                                                            y2={y}
                                                        />
                                                    )
                                            )}
                                        </g>
                                    );
                                })}
                                {map.axis !== "epochDay" && (
                                    <line
                                        stroke={g.border.strong}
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
                                        const end = dayFor(
                                            last.taskId,
                                            epochOf(last.scheduled.end ?? model.todayIso)
                                        );
                                        return (
                                            <line
                                                opacity={0.28 * dim(last.taskId)}
                                                stroke={g.text.tertiary}
                                                strokeLinecap="round"
                                                strokeWidth={5}
                                                x1={x(end)}
                                                x2={x(Math.max(line.endDay, end))}
                                                y1={y}
                                                y2={y}
                                            />
                                        );
                                    })()}
                            </g>
                        );
                    })}
                    {/* Over the lines, under the dots and the arrows: they win where they cross. */}
                    {due && dueDay != null && (
                        <DueGrip
                            height={height}
                            tip={text.dueDrag}
                            x={x(dueShown!)}
                            onPress={pressDue}
                        />
                    )}
                    {startMarkDay != null && (rootStart || startSaved) && rootStart && (
                        <DueGrip
                            height={height}
                            hollow={!startSaved}
                            kind="start"
                            tip={text.startDrag}
                            x={x(startShown!)}
                            onPress={pressRootStart}
                        />
                    )}
                    {/* What the pointer can land on to remove a link. */}
                    {arrows.map((a) => (
                        <path
                            key={a.key}
                            d={a.d}
                            data-arrow={a.key}
                            fill="none"
                            pointerEvents="stroke"
                            stroke="transparent"
                            strokeWidth={14}
                            onPointerEnter={() => arrow.enter(a.key)}
                            onPointerLeave={arrow.leave}
                        />
                    ))}
                    {hotArrow && (
                        <g mask={gaps}>
                            <path
                                d={hotArrow.d}
                                fill="none"
                                opacity={0.5}
                                pointerEvents="none"
                                stroke={g.accent.solid}
                                strokeWidth={5}
                            />
                        </g>
                    )}
                    {/* Under the stops, so the dot in hand lies over the ring it lands in. */}
                    {move && (
                        <MoveMark
                            date={moveText}
                            fromX={x(move.from)}
                            height={height}
                            landX={x(move.day)}
                            r={R}
                            width={view.width}
                            x={x(dayFor(move.taskId, move.day))}
                            y={yOf(
                                map.lines[map.stopByTaskId.get(move.taskId)?.line ?? 0]?.row ?? 0
                            )}
                        />
                    )}
                    {/* A title pushed a level away is tied to its stop. */}
                    <g mask={gaps}>
                        {[...labels.entries()].map(([id, p]) => {
                            if (p.level === 0 || move?.taskId === id) return null;
                            const y = yOf(p.i.row);
                            const up = p.side === "above";
                            const stopDay = map.stopByTaskId.get(id)!.day;
                            const shift = x(dayFor(id, stopDay)) - xOfDay(axis, stopDay);
                            return (
                                <line
                                    key={id}
                                    opacity={dim(id) * 0.6}
                                    stroke={g.border.strong}
                                    x1={p.i.x + shift}
                                    x2={p.x + shift}
                                    y1={up ? y - R : y + R}
                                    y2={labelY(y, p.side, p.level) + (up ? 4 : -10)}
                                />
                            );
                        })}
                    </g>
                    {lines.map((line) =>
                        map.stops
                            .filter((s) => s.line === line.index)
                            .map((s) => {
                                const task = info.get(s.taskId);
                                if (!task) return null;
                                const y = yOf(line.row);
                                const cx = x(dayFor(s.taskId, s.day));
                                const shift = cx - xOfDay(axis, s.day);
                                const movable = canMove(s.taskId);
                                const onChain = critical.has(s.taskId);
                                const place = labels.get(s.taskId);
                                return (
                                    <g
                                        key={s.taskId}
                                        aria-describedby={movable ? hintId : undefined}
                                        aria-haspopup="dialog"
                                        data-stop={s.taskId}
                                        opacity={dim(s.taskId)}
                                        role="button"
                                        tabIndex={s.taskId === tabStop ? 0 : -1}
                                        aria-keyshortcuts={
                                            [
                                                movable && "Shift+ArrowLeft Shift+ArrowRight",
                                                canLink(s.taskId) && "+",
                                            ]
                                                .filter(Boolean)
                                                .join(" ") || undefined
                                        }
                                        aria-label={[
                                            nameOf(task),
                                            waitsText(task, info, model.isMilestone),
                                        ]
                                            .filter(Boolean)
                                            .join(", ")}
                                        onKeyDown={(e) => onKeyDown(e, s.taskId)}
                                        onBlur={() => {
                                            blurred(s.taskId);
                                            handle.blurred(s.taskId);
                                            mover.onBlur();
                                        }}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            if (!mover.swallowed()) open(s.taskId);
                                        }}
                                        onFocus={(e: React.FocusEvent<SVGGElement>) => {
                                            setLastId(s.taskId);
                                            if (cameBack(s.taskId)) return;
                                            // Only a focus the keyboard made: a click opens
                                            // the task.
                                            if (!e.currentTarget.matches(":focus-visible")) return;
                                            show(s.taskId);
                                            handle.show(s.taskId);
                                        }}
                                        onPointerEnter={(e) => {
                                            if (e.pointerType === "mouse" && !move && !drag) {
                                                hover(s.taskId);
                                                handle.show(s.taskId);
                                            }
                                        }}
                                        // A lifted finger "leaves" too: its card stays.
                                        onPointerLeave={(e) => {
                                            if (e.pointerType !== "mouse") return;
                                            leave();
                                            handle.leave();
                                        }}
                                    >
                                        <circle
                                            className="ring"
                                            cx={cx}
                                            cy={y}
                                            fill="none"
                                            opacity={0}
                                            r={R + 5}
                                            stroke={g.accent.solid}
                                            strokeWidth={2.5}
                                        />
                                        {/* The dot: what is dragged to change the date. */}
                                        <g
                                            cursor={movable ? "ew-resize" : undefined}
                                            data-dot={s.taskId}
                                            onPointerDown={(e: React.PointerEvent) => {
                                                if (!svgRef.current) return;
                                                if (movable) hide();
                                                mover.press(
                                                    e,
                                                    s.taskId,
                                                    trackOf(svgRef.current),
                                                    () => hold(s.taskId)
                                                );
                                            }}
                                        >
                                            {!movable && !task.done && map.axis === "epochDay" && (
                                                <title>{text.cannotMove}</title>
                                            )}
                                            <circle
                                                cx={cx}
                                                cy={y}
                                                fill="transparent"
                                                r={Math.min(R + 8, Math.max(R, axis.dayPx / 2))}
                                            />
                                            <StatusDot
                                                cx={cx}
                                                cy={y}
                                                dashed={task.scheduled.estimated}
                                                late={task.scheduled.late}
                                                look={lookOf(task)}
                                                r={R}
                                            />
                                        </g>
                                        {s.taskId === decidingId && (
                                            <FinishFlag
                                                dir={rtl ? -1 : 1}
                                                x={cx + (rtl ? -1 : 1) * (R + 6)}
                                                y={y}
                                            />
                                        )}
                                        {task.outsideWaits.length > 0 && (
                                            <path
                                                // Above the start handle's place, which is
                                                // beside the dot on a task of one day.
                                                d={`M${cx - (rtl ? -1 : 1) * (R + 6)},${y - 14} l5,5 l-5,5 l-5,-5 Z`}
                                                data-outside={s.taskId}
                                                fill={g.surface.default}
                                                stroke={g.text.secondary}
                                                strokeWidth={1.5}
                                            />
                                        )}
                                        {/* The date chip takes the title's place while it moves. */}
                                        {place && move?.taskId !== s.taskId && (
                                            <text
                                                fontSize={11}
                                                fontWeight={onChain ? 600 : 400}
                                                paintOrder="stroke"
                                                stroke={g.surface.default}
                                                strokeLinejoin="round"
                                                strokeWidth={3}
                                                textAnchor="middle"
                                                x={place.x + shift}
                                                y={labelY(y, place.side, place.level)}
                                                fill={
                                                    onChain
                                                        ? g.text.primary
                                                        : task.done
                                                          ? g.text.tertiary
                                                          : g.text.secondary
                                                }
                                            >
                                                {place.i.text}
                                            </text>
                                        )}
                                    </g>
                                );
                            })
                    )}
                    {/* A dot in hand says so where it was, too. */}
                    {startMove && (
                        <MoveMark
                            date={moveText}
                            fromX={x(startMove.from)}
                            height={height}
                            landX={x(startMove.day)}
                            r={R}
                            width={view.width}
                            x={x(startAt ?? startMove.day)}
                            y={yOf(
                                map.lines[map.stopByTaskId.get(startMove.taskId)?.line ?? 0]
                                    ?.row ?? 0
                            )}
                        />
                    )}
                    {/* Where each line starts, over the dots: its own place to take hold. */}
                    {map.axis === "epochDay" &&
                        lines.flatMap((line) =>
                            map.stops
                                .filter((s) => s.line === line.index)
                                .map((s) => {
                                    const task = info.get(s.taskId);
                                    if (!task || task.done) return null;
                                    const inHand = startMove?.taskId === s.taskId;
                                    const day = inHand
                                        ? (startAt ?? startMove.day)
                                        : drawnStartDay(task.scheduled, model.workingDays);
                                    const saved = !!task.scheduled.savedStart || inHand;
                                    const movable = canMove(s.taskId);
                                    if (day == null || (!movable && !saved)) return null;
                                    const endX = x(dayFor(s.taskId, s.day));
                                    return (
                                        <g key={s.taskId} opacity={dim(s.taskId)}>
                                            <StartHandle
                                                hintId={`${hintId}-start`}
                                                saved={saved}
                                                tabIndex={s.taskId === tabStop ? 0 : -1}
                                                taskId={s.taskId}
                                                tip={text.startDrag}
                                                x={startHandleX(x(day), endX, rtl)}
                                                y={yOf(line.row)}
                                                label={`${fmt(text.startMark, {
                                                    date: dateLabel(Math.round(day)),
                                                })}, ${task.displayId}`}
                                                reach={startReach(
                                                    Math.min(
                                                        Math.abs(
                                                            endX - startHandleX(x(day), endX, rtl)
                                                        ),
                                                        // The dot before it on the line.
                                                        s.position > 0 ? view.dayPx : Infinity
                                                    )
                                                )}
                                                onBlur={startMover.onBlur}
                                                onKeyDown={(e) =>
                                                    void startMover.onKey(e, s.taskId, rtl)
                                                }
                                                onPress={
                                                    movable
                                                        ? (e) => {
                                                              if (!svgRef.current) return;
                                                              hide();
                                                              handle.hide();
                                                              startMover.press(
                                                                  e,
                                                                  s.taskId,
                                                                  trackOf(svgRef.current)
                                                              );
                                                          }
                                                        : undefined
                                                }
                                            />
                                        </g>
                                    );
                                })
                        )}
                    {preview()}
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
                                y={labelY(yOf(p.i.row), p.side, p.level)}
                                x={
                                    p.x +
                                    x(
                                        dayFor(-p.i.taskId, map.stopByTaskId.get(-p.i.taskId)!.day)
                                    ) -
                                    xOfDay(axis, map.stopByTaskId.get(-p.i.taskId)!.day)
                                }
                            >
                                {p.i.text}
                            </text>
                        ))}
                        {links.map((l) => (
                            <path key={l.key} d={l.head} fill={l.color} opacity={l.opacity} />
                        ))}
                    </g>
                </Box>
                {hotAction()}
                {handleAt && (
                    <LinkHandle
                        key={`handle-${handleId}`}
                        held={held != null}
                        taskId={handleId!}
                        x={handleAt.x * zoom}
                        y={handleAt.y * zoom}
                        label={fmt(text.linkHandle, {
                            first: linking.names(handleId!, handleId!).first,
                        })}
                        onLeave={handle.leave}
                        onPress={(e) => startLink(e, handleId!)}
                        onEnter={() => {
                            // Its own tooltip takes the card's place.
                            handle.keep();
                            hide();
                        }}
                    />
                )}
                {card && cardTask && (
                    <StopCard
                        key={cardTask.taskId}
                        box={card}
                        facts={<StopFacts targetSource={model.targetSource} task={cardTask} />}
                        task={cardTask}
                        onEnter={keep}
                        onLeave={leave}
                        onAddWait={
                            canLink(cardTask.taskId)
                                ? () => {
                                      hide();
                                      onAddWait(cardTask.taskId);
                                  }
                                : undefined
                        }
                    />
                )}
            </Box>
        </>
    );
};
