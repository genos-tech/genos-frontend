// Where the Line map draws things (MIP-3116, plan MIP-2961): the time axis, the x of a day, and
// the places of the stop labels. Pure: reads `layoutLineMap`'s result, draws nothing.
//
// Rules, in short:
// - Up to 40 days the map fits its box (at least `MIN_DAY_PX` a day). A longer milestone has at
//   least `WEEK_DAY_PX` a day, labels weeks, and scrolls sideways.
// - A label sits above or below its stop, on one of two levels. It takes the first free place;
//   when all four are taken it is left out (the stop keeps its name for assistive tech and its
//   place in the side panel), so no label ever covers another label.
// - In a right-to-left language time runs right to left: `x` is mirrored, nothing else changes.

import type { LabelSide, LineMap } from "./layoutLineMap";

export const MIN_DAY_PX = 26;
export const WEEK_DAY_PX = 16;
export const LONG_MILESTONE_DAYS = 40;
export const ROW_HEIGHT = 96;
export const PAD_X = 36;
export const AXIS_HEIGHT = 38;
export const LABEL_LEVELS = 2;

export type Axis = {
    /** The first and last day drawn (see `LineMap.axis`). */
    firstDay: number;
    lastDay: number;
    dayPx: number;
    /** Total drawn width in px, padding included. */
    width: number;
    /** True when the milestone is longer than `LONG_MILESTONE_DAYS`: weeks are labelled. */
    weekly: boolean;
    rtl: boolean;
};

const clampDays = (n: number) => Math.max(1, n);

/** The axis for the visible lines (plus today, when the axis is in real days). */
export const buildAxis = (
    map: LineMap,
    visibleLines: number,
    todayDay: number | null,
    boxWidth: number,
    rtl: boolean
): Axis => {
    let first = Infinity;
    let last = -Infinity;
    for (let i = 0; i < visibleLines; i++) {
        const line = map.lines[i];
        if (!line) continue;
        first = Math.min(first, line.startDay);
        last = Math.max(last, line.endDay);
    }
    if (!Number.isFinite(first)) {
        first = 0;
        last = 0;
    }
    if (map.axis === "epochDay" && todayDay != null) {
        first = Math.min(first, todayDay);
        last = Math.max(last, todayDay);
    }
    // A day of room on both sides so the first and last stop never sit on the edge.
    first -= 1;
    last += 1;
    const days = clampDays(last - first);
    const weekly = map.axis === "epochDay" && days > LONG_MILESTONE_DAYS;
    const fit = (boxWidth - PAD_X * 2) / days;
    const dayPx = Math.max(weekly ? WEEK_DAY_PX : MIN_DAY_PX, fit);
    return {
        firstDay: first,
        lastDay: last,
        dayPx,
        width: Math.ceil(days * dayPx + PAD_X * 2),
        weekly,
        rtl,
    };
};

/** The x of a day: left to right, mirrored for a right-to-left language. */
export const xOfDay = (axis: Axis, day: number): number => {
    const ltr = PAD_X + (day - axis.firstDay) * axis.dayPx;
    return axis.rtl ? axis.width - ltr : ltr;
};

/** Width of a label in px: a monospace-ish estimate, so layout needs no measuring. */
export const labelWidth = (text: string): number => Math.ceil(text.length * 6.6 + 8);

export type LabelPlace = { side: LabelSide; level: number };

export type LabelInput = {
    taskId: number;
    row: number;
    x: number;
    text: string;
    /** The side `layoutLineMap` prefers. */
    prefer: LabelSide;
};

/**
 * The place of every label, or null for a label left out. Labels are placed in the order given
 * (the tightest line first), each in the first free place of its row: preferred side level 0,
 * other side level 0, preferred side level 1, other side level 1.
 */
export const placeLabels = (inputs: readonly LabelInput[]): Map<number, LabelPlace | null> => {
    const taken = new Map<string, Array<[number, number]>>();
    const out = new Map<number, LabelPlace | null>();
    for (const item of inputs) {
        const w = labelWidth(item.text);
        const lo = item.x - w / 2;
        const hi = item.x + w / 2;
        const other: LabelSide = item.prefer === "above" ? "below" : "above";
        const order: LabelPlace[] = [];
        for (let level = 0; level < LABEL_LEVELS; level++) {
            order.push({ side: item.prefer, level }, { side: other, level });
        }
        let chosen: LabelPlace | null = null;
        for (const place of order) {
            const key = `${item.row}:${place.side}:${place.level}`;
            const list = taken.get(key) ?? [];
            if (list.some(([a, b]) => lo < b + 2 && a < hi + 2)) continue;
            list.push([lo, hi]);
            taken.set(key, list);
            chosen = place;
            break;
        }
        out.set(item.taskId, chosen);
    }
    return out;
};

/** The calendar date (YYYY-MM-DD) of a day number; both count whole days in UTC. */
export const isoOfDay = (day: number): string => {
    const d = new Date(day * 86_400_000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

/** Monday of the week a day number falls in (epoch day 4 is a Monday). */
export const mondayOf = (day: number): number => day - ((((day + 3) % 7) + 7) % 7);

/** True for Saturday and Sunday. */
export const isWeekend = (day: number): boolean => (((day + 3) % 7) + 7) % 7 >= 5;

/**
 * The first day of a task's days of work: `days` working days ending on `endDay`, but never
 * before `notBefore` (the earliest day it can start). The solid part of a line is drawn from
 * here, so a task due in three weeks that takes two days is not drawn three weeks long.
 */
export const workStartDay = (endDay: number, days: number, notBefore: number): number => {
    let day = endDay;
    let left = Math.max(1, Math.round(days)) - 1;
    while (left > 0 && day > notBefore) {
        day -= 1;
        if (!isWeekend(day)) left -= 1;
    }
    return Math.max(day, notBefore);
};
