// Where the Line map draws things (MIP-3116, plan MIP-2961): the time axis, the x of a day, and
// the places of the stop labels. Pure: reads `layoutLineMap`'s result, draws nothing.
//
// Rules, in short:
// - Up to 40 days the map fits its box (at least `MIN_DAY_PX` a day). A longer milestone has at
//   least `WEEK_DAY_PX` a day, labels weeks, and scrolls sideways.
// - A label (the task's title, shortened) sits above or below its stop. It takes the first free
//   place, going one level further out each time, so every stop keeps its label and no label ever
//   covers another. A row is as tall as its labels need. A shortened title then takes the free
//   room beside it (MIP-3155).
// - In a right-to-left language time runs right to left: `x` is mirrored, nothing else changes.

import type { LabelSide, LineMap } from "./layoutLineMap";
import { isWorkingDay, type WorkingDays } from "./workingDays";

export const MIN_DAY_PX = 34;
export const WEEK_DAY_PX = 22;
export const LONG_MILESTONE_DAYS = 40;
export const PAD_X = 36;
export const AXIS_HEIGHT = 38;
/** A title on the map is cut to this width to find its place; the whole one is in the tooltip. */
export const LABEL_MAX_PX = 150;
/** A cut title with free room beside it grows up to this width. */
export const LABEL_GROWN_MAX_PX = 240;
export const LABEL_LINE_PX = 14;
/** The least room above and below the line of a row. */
const ROW_HALF = 40;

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
    rtl: boolean,
    dueDay: number | null = null,
    /** The least width of a day when weeks are labelled (a project spans more days). */
    weekDayPx: number = WEEK_DAY_PX,
    /** A start date's mark, drawn like the due date's (MIP-3227). */
    startDay: number | null = null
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
    if (map.axis === "epochDay") {
        for (const day of [todayDay, dueDay, startDay]) {
            if (day == null) continue;
            first = Math.min(first, day);
            last = Math.max(last, day);
        }
    }
    // A day of room on both sides so the first and last stop never sit on the edge.
    first -= 1;
    last += 1;
    const days = clampDays(last - first);
    const weekly = map.axis === "epochDay" && days > LONG_MILESTONE_DAYS;
    const fit = (boxWidth - PAD_X * 2) / days;
    const dayPx = Math.max(weekly ? weekDayPx : MIN_DAY_PX, fit);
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

/** The day at an x of the drawing, with its fraction: the inverse of `xOfDay`. */
export const dayAtX = (axis: Axis, x: number): number =>
    axis.firstDay + ((axis.rtl ? axis.width - x : x) - PAD_X) / axis.dayPx;

/**
 * The day under the pointer, with its fraction. `box` is where the drawing is on the screen now,
 * so scrolling and the dialog's place are in it; its width gives the scale it is drawn at.
 */
export const dayAtPointer = (
    axis: Axis,
    box: { left: number; width: number },
    clientX: number
): number => {
    const scale = box.width > 0 ? box.width / axis.width : 1;
    return dayAtX(axis, (clientX - box.left) / scale);
};

/** This near the edge of what is in view, the map scrolls under a held dot. */
const EDGE_PX = 40;
/** A dot picked up at the very edge still has this far to go before full speed. */
const EDGE_MIN_PX = 12;

/**
 * How hard a held dot pushes at the edge of the view: 0 away from it, up to 1 (right) or -1
 * (left) on it. It starts gently, and a dot picked up inside the zone pushes only once it is
 * pulled further out than where it was picked up.
 */
export const edgePush = (
    x: number,
    startX: number,
    view: { left: number; right: number }
): number => {
    const push = (gap: number, startGap: number) => {
        const zone = Math.min(EDGE_PX, startGap);
        if (gap >= zone) return 0;
        return Math.min(1, (zone - gap) / Math.max(EDGE_MIN_PX, zone)) ** 2;
    };
    const right = push(view.right - x, view.right - startX);
    const left = push(x - view.left, startX - view.left);
    return right > 0 ? right : left > 0 ? -left : 0;
};

/**
 * Where the two words over the Today and due-date lines sit (their centres). Apart, each sits on
 * its line. Too close, they stand side by side around the middle, each on its own line's side.
 * Neither ever sticks out of the map: a line near an edge has its word moved inwards.
 */
export const placeMarks = (
    today: { x: number; width: number },
    due: { x: number; width: number },
    width: number,
    rtl: boolean
): { today: number; due: number } => {
    const gap = 6;
    const room = (today.width + due.width) / 2 + gap;
    const inside = (m: { x: number; width: number }) =>
        Math.max(m.width / 2, Math.min(m.x, width - m.width / 2));
    const apart = { today: inside(today), due: inside(due) };
    if (Math.abs(apart.today - apart.due) >= room) return apart;
    // On the same day, Today reads first.
    const todayFirst = today.x === due.x ? !rtl : today.x < due.x;
    const [a, b] = todayFirst ? [today, due] : [due, today];
    const total = a.width + gap + b.width;
    const start = Math.max(0, Math.min((today.x + due.x) / 2 - total / 2, width - total));
    const left = start + a.width / 2;
    const right = start + a.width + gap + b.width / 2;
    return todayFirst ? { today: left, due: right } : { today: right, due: left };
};

/** Chinese, Japanese and full-width characters take about one em, the others about 0.6. */
const charWidth = (c: string): number => ((c.codePointAt(0) ?? 0) >= 0x2e80 ? 11.2 : 6.6);

/** Width of a label in px: an estimate, so layout needs no measuring. */
export const labelWidth = (text: string): number => {
    let w = 8;
    // The direction marks `fitLabel` adds take no room.
    for (const c of text) if (c !== "\u200e" && c !== "\u200f") w += charWidth(c);
    return Math.ceil(w);
};

/** The first letter is of a script written right to left. */
const RTL_FIRST = /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u;

/** `text`, cut with "…" when it is wider than `max` px. */
export const fitLabel = (text: string, max: number = LABEL_MAX_PX): string => {
    if (labelWidth(text) <= max) return text;
    let out = "";
    let w = 8 + 11.2; // the "…"
    for (const c of text) {
        w += charWidth(c);
        if (w > max) break;
        out += c;
    }
    // The mark keeps the "…" at the end of the words: an English name in a right-to-left page
    // would show it in front.
    return `${out.trimEnd()}…${RTL_FIRST.test(text) ? "\u200f" : "\u200e"}`;
};

export type LabelPlace = { side: LabelSide; level: number; x: number };

export type LabelInput = {
    taskId: number;
    row: number;
    x: number;
    text: string;
    /** The whole title, when `text` is a cut one that may grow (see `growLabels`). */
    full?: string;
    /** The side `layoutLineMap` prefers. */
    prefer: LabelSide;
};

/**
 * The place of every label. Labels are placed in the order given (the tightest line first), each
 * in the first free place of its row: preferred side level 0, other side level 0, preferred side
 * level 1, and so on. `width` keeps a label near an edge inside the map (its `x` moves).
 */
export const placeLabels = (
    inputs: readonly LabelInput[],
    width = Infinity
): Map<number, LabelPlace> => {
    const taken = new Map<string, Array<[number, number]>>();
    const out = new Map<number, LabelPlace>();
    for (const item of inputs) {
        const w = labelWidth(item.text);
        const x = Math.max(w / 2 + 2, Math.min(item.x, width - w / 2 - 2));
        const lo = x - w / 2;
        const hi = x + w / 2;
        const other: LabelSide = item.prefer === "above" ? "below" : "above";
        for (let level = 0; !out.has(item.taskId); level++) {
            for (const side of [item.prefer, other]) {
                const key = `${item.row}:${side}:${level}`;
                const list = taken.get(key) ?? [];
                if (list.some(([a, b]) => lo < b + 2 && a < hi + 2)) continue;
                list.push([lo, hi]);
                taken.set(key, list);
                out.set(item.taskId, { side, level, x });
                break;
            }
        }
    }
    return out;
};

/** More than the widest character, so a title that has room always gains at least one. */
const GROW_STEP_PX = 12;

/**
 * Gives each cut title the room left beside it in its own slot, up to `LABEL_GROWN_MAX_PX`. No
 * title changes row, side or level, so the rows keep their heights. Titles that want the same
 * room grow in turn and share it. A title moves off its stop only as far as it has to.
 */
export const growLabels = (
    inputs: readonly LabelInput[],
    places: ReadonlyMap<number, LabelPlace>,
    width = Infinity
): Map<number, LabelPlace & { text: string }> => {
    const out = new Map<number, LabelPlace & { text: string }>();
    const slots = new Map<string, number[]>();
    for (const item of inputs) {
        const p = places.get(item.taskId);
        if (!p) continue;
        out.set(item.taskId, { ...p, text: item.text });
        const key = `${item.row}:${p.side}:${p.level}`;
        slots.set(key, [...(slots.get(key) ?? []), item.taskId]);
    }
    for (const list of slots.values()) list.sort((a, b) => out.get(a)!.x - out.get(b)!.x);
    const half = (id: number) => labelWidth(out.get(id)!.text) / 2;
    // The width each cut title is allowed so far. It rises in steps even where a step gains no
    // letter (the next one is a space), so that title still gets to the letter after it.
    const allowed = new Map<number, number>();
    let growing = inputs.filter((i) => i.full && i.full !== i.text && out.has(i.taskId));
    while (growing.length > 0) {
        growing = growing.filter((item) => {
            const own = out.get(item.taskId)!;
            const list = slots.get(`${item.row}:${own.side}:${own.level}`)!;
            const at = list.indexOf(item.taskId);
            const prev = list[at - 1];
            const next = list[at + 1];
            const lo = prev == null ? 2 : out.get(prev)!.x + half(prev) + 2;
            const hi = next == null ? width - 2 : out.get(next)!.x - half(next) - 2;
            const was = allowed.get(item.taskId) ?? labelWidth(own.text);
            const max = Math.min(was + GROW_STEP_PX, hi - lo, LABEL_GROWN_MAX_PX);
            if (max <= was) return false;
            allowed.set(item.taskId, max);
            const text = fitLabel(item.full!, max);
            const w = labelWidth(text);
            if (w > labelWidth(own.text) && w <= hi - lo) {
                own.text = text;
                own.x = Math.max(lo + w / 2, Math.min(item.x, hi - w / 2));
            }
            return own.text !== item.full;
        });
    }
    return out;
};

export type RowBands = {
    /** The y of each row's line. */
    lineY: number[];
    /** The height of the whole map, axis included. */
    height: number;
};

/** The y of each row's line, each row as tall as its deepest labels above and below need. */
export const rowBands = (
    rowCount: number,
    inputs: readonly LabelInput[],
    places: ReadonlyMap<number, LabelPlace>
): RowBands => {
    const above = new Array<number>(rowCount).fill(0);
    const below = new Array<number>(rowCount).fill(0);
    for (const item of inputs) {
        const p = places.get(item.taskId);
        if (!p) continue;
        const side = p.side === "above" ? above : below;
        side[item.row] = Math.max(side[item.row], p.level + 1);
    }
    let top = AXIS_HEIGHT;
    const lineY: number[] = [];
    for (let row = 0; row < rowCount; row++) {
        const y = top + Math.max(ROW_HALF, 23 + above[row] * LABEL_LINE_PX);
        lineY.push(y);
        top = y + Math.max(ROW_HALF, 21 + below[row] * LABEL_LINE_PX);
    }
    return { lineY, height: top };
};

/** The calendar date (YYYY-MM-DD) of a day number; both count whole days in UTC. */
export const isoOfDay = (day: number): string => {
    const d = new Date(day * 86_400_000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

/** Monday of the week a day number falls in (epoch day 4 is a Monday). */
export const mondayOf = (day: number): number => day - ((((day + 3) % 7) + 7) % 7);

/**
 * The first day of a task's days of work: `days` working days ending on `endDay`, but never
 * before `notBefore` (the earliest day it can start). The solid part of a line is drawn from
 * here, so a task due in three weeks that takes two days is not drawn three weeks long.
 */
export const workStartDay = (
    endDay: number,
    days: number,
    notBefore: number,
    workingDays?: WorkingDays
): number => {
    let day = endDay;
    let left = Math.max(1, Math.round(days)) - 1;
    while (left > 0 && day > notBefore) {
        day -= 1;
        if (isWorkingDay(day, workingDays)) left -= 1;
    }
    return Math.max(day, notBefore);
};

/** The width of a day on the ruler a held row of the phone list turns into. */
export const RULER_DAY_PX = 24;

/** Where a ruler was laid: the x a day had when the finger came down, and the px slid since. */
export type Ruler = { day: number; x: number; width: number; slid: number };

/** The x of a day on the ruler, and the day at an x: time runs right to left in `ar`. */
export const rulerX = (r: Ruler, day: number, rtl: boolean): number =>
    r.x - r.slid + (rtl ? -1 : 1) * (day - r.day) * RULER_DAY_PX;
export const rulerDay = (r: Ruler, x: number, rtl: boolean): number =>
    r.day + ((rtl ? -1 : 1) * (x - r.x + r.slid)) / RULER_DAY_PX;

/** The day number (days since 1970-01-01) of a YYYY-MM-DD date. */
export const dayNumberOfIso = (iso: string): number => {
    const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
    return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
};

/** The radius of a start handle's dot, and how far from a task's dot its centre stays. */
export const START_R = 4;
export const START_CLEAR_PX = 15;

/** The x of a start handle: at the start, but beside the task's dot when the two would meet
 *  (a task of one day). "Beside" is the earlier side: the right in a right-to-left map. */
export const startHandleX = (startX: number, endX: number, rtl: boolean): number =>
    rtl ? Math.max(startX, endX + START_CLEAR_PX) : Math.min(startX, endX - START_CLEAR_PX);

/** The day a task's line starts and its handle stands on: the start a person set, else the
 *  estimate (its days of work back from its finish). Null without dates. */
export const drawnStartDay = (
    task: {
        start: string | null;
        end: string | null;
        savedStart?: string | null;
        effortDays: number;
    },
    workingDays?: WorkingDays
): number | null => {
    if (task.end == null) return null;
    const end = dayNumberOfIso(task.end);
    if (task.savedStart) return Math.min(dayNumberOfIso(task.savedStart), end);
    const notBefore = Math.min(dayNumberOfIso(task.start ?? task.end), end);
    return workStartDay(end, task.effortDays, notBefore, workingDays);
};

/** The day a milestone's start handle stands on: its saved start, else the day its first open
 *  task starts, never after the day it is drawn on. Null with neither. */
export const startDayOfRow = (row: {
    savedStart?: string | null;
    start?: string | null;
    due: string | null;
}): number | null => {
    const iso = row.savedStart ?? row.start ?? row.due;
    if (!iso) return null;
    const day = dayNumberOfIso(iso);
    return !row.savedStart && row.due ? Math.min(day, dayNumberOfIso(row.due)) : day;
};

/** The reach of a start handle `gap` px from the nearest task's dot: wide enough to take,
 *  narrow enough to leave that dot its own, and 24 px at most. */
export const startReach = (gap: number): number =>
    Math.min(12, Math.max(START_CLEAR_PX - 8, gap - 8));
