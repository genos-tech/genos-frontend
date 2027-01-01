/**
 * The typed Genos report (inbox `item_type` 10, body `version: 2`, MIP-1208).
 *
 * genos-api stores `{version: 2, title, text, stats?, sections: [{heading, key?, emoji?,
 * items: [{text, link?, kind?, project?, display_id?, title?, status?, priority?, due_date?,
 * overdue_days?, detail?, task_id?, why?, can_answer?}]}]}`. See genos-docs `operations/SCHEDULER.md`, "The body a card
 * reads". The server whitelists every field, but a stored row can predate a rule and a client
 * that trusts the server's cleaning has one line of defence, so each field is checked again
 * here: a value that fails its check is dropped (the line keeps its `text`), never repaired.
 *
 * Plain text only: nothing here is markdown or HTML, and a link goes through `safeReportLink`.
 * Section order and item order are the server's final word and are not changed here.
 *
 * `parseGenosReport` (the version-less path) is untouched: a body without `version` renders
 * exactly as before.
 */

import { WORKFLOW_STATUS_NAMES } from "../../tasks/meta/taskStatuses";
import { safeReportLink } from "./genosReport";

export const REPORT_KINDS = [
    "task",
    "todo",
    "event",
    "note",
    "chat",
    "request",
    "mention",
    "milestone",
    "project",
    "more",
] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

/** The statuses the server may send (`Deleted` is never one). */
export const REPORT_STATUSES = WORKFLOW_STATUS_NAMES;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_PRIORITIES = ["Minimal", "Low", "Normal", "High", "Critical"] as const;
export type ReportPriority = (typeof REPORT_PRIORITIES)[number];

export type ReportProject = { id: number; name: string; code: string };

/** The second task of a line about two (a tidy report's "same work", MIP-4097). */
export type ReportOther = {
    taskId: number;
    displayId: string;
    title: string;
    status: ReportStatus | null;
    customStatusId: number | null;
    link: string | null;
};

/** The lines whose two answers move one of two dates. */
export const REPORT_DATE_CODES = [
    "due_before_start",
    "due_after_milestone",
    "due_before_blocker",
] as const;
export type ReportDateCode = (typeof REPORT_DATE_CODES)[number];

/** What the two answers of a tidy report's line need (MIP-4100). `seen` and `otherSeen` are what
 *  the server saw; they go back with the press, and a task that differs is not touched. */
export const REPORT_FIX_CODES = [
    "same",
    "under_finished",
    "nothing_blocks",
    "still_waits",
    "all_done",
    "quiet",
    "still_needed",
    "no_place",
    ...REPORT_DATE_CODES,
] as const;
/** One of a line's two date answers: whose date moves, which one, and to when. */
export type ReportMove = {
    who: "task" | "start" | "due" | "other" | "milestone";
    taskId: number;
    displayId: string;
    field: "due_date" | "start_date";
    /** "" when the person picks the day. */
    to: string;
    /** The assignee, when that is not the reader. */
    owner: string;
};
export type ReportFix = {
    code: (typeof REPORT_FIX_CODES)[number];
    seen: string;
    /** "same" only: the second task. */
    otherSeen: string;
    /** The status the first answer sets. */
    to: ReportStatus | null;
    /** The place "no_place" offers; null when the person picks one. */
    parent: { taskId: number; displayId: string; title: string } | null;
    /** The assignee, when that is not the reader: named before anything changes. */
    owner: string;
    /** Open sub-tasks under the task: closing or rejecting it makes them read as finished. */
    below: number;
    /** A milestone: it cannot be moved. */
    milestone: boolean;
    /** The two date answers; empty for any other line. */
    moves: ReportMove[];
};

/** What "Look deeper" runs, and its cost in thousandths of an AI credit. `to` is the most one run
 *  is charged; the card shows only that (MIP-4159). */
export type ReportDeeper = { skill: string; from: number; to: number };

export type ReportItemV2 = {
    text: string;
    link: string | null;
    /** null: the line has no (or an unknown) kind and is drawn as plain text. */
    kind: ReportKind | null;
    project: ReportProject | null;
    displayId: string;
    title: string;
    /** A status the app knows, drawn with its common label. */
    status: ReportStatus | null;
    /** A status string the app does not know: shown as plain text, never styled. */
    statusOther: string;
    priority: ReportPriority | null;
    /** The project's own status behind `status` (MIP-2757); null when none or an older report. */
    customStatusId: number | null;
    /** `YYYY-MM-DD`, a real day. */
    dueDate: string | null;
    overdueDays: number | null;
    detail: string;
    /** The task's id, a positive integer. Used for one thing only: the URL of the answer
     *  request (`PUT /user/memory/marks/<task_id>/`). null when absent or not an integer. */
    taskId: number | null;
    /** Why the server put the line in the report (`due_soon`, `sprint`, `blocked`, `overdue`,
     *  `activity`, `important`, `new`, `changed`), as a plain string; "" when it did not say.
     *  The card does not draw it (a report is short); it is parsed for the day a surface needs it. */
    why: string;
    /** The server allows the "On it" / "Not important" answers on this line. It is sent as a
     *  JSON `true` and nothing else counts (a string "true" does not), and only on a task line
     *  that also has a valid `taskId`. A report with recording off, or one stored before the
     *  buttons, never has it. */
    canAnswer: boolean;
    other: ReportOther | null;
    fix: ReportFix | null;
};

export type ReportStat = { key: string; count: number; emoji: string };

export type ReportSectionV2 = {
    heading: string;
    key: string | null;
    emoji: string;
    items: ReportItemV2[];
    /** How many lines there are when `items` lists only some (a tidy report's question). */
    total: number | null;
};

export type GenosReportV2 = {
    title: string;
    summary: string;
    stats: ReportStat[];
    sections: ReportSectionV2[];
    /** A tidy report only (MIP-4097): the one project it is about ("" for all), and "Look deeper". */
    tidy: { projectName: string; deeper: ReportDeeper | null } | null;
};

// The server's own caps, applied again so a hand-written row cannot make the card unbounded.
const MAX_SECTIONS = 12;
const MAX_ITEMS = 31; // 30 lines and the closing "and N more" line
const MAX_STATS = 8;
const MAX_TEXT = 240;
const MAX_HEADING = 120;
const MAX_WHY = 120;
const MAX_PROJECT_NAME = 100;
const MAX_PROJECT_CODE = 6;
const MAX_DISPLAY_ID = 24;
const MAX_COUNT = 99999;
const MAX_OVERDUE_DAYS = 36500;

/** A skill's name as it is typed after "/": nothing else may reach the question. */
const SKILL_PATTERN = /^[a-z][a-z0-9-]{1,63}$/;
const KEY_PATTERN = /^[a-z][a-z_]{0,31}$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** What the server stamps for each key (`schedule_jobs.EMOJI`). Used when a body's own emoji
 *  is missing or fails the check below; a key not in this table gets no emoji. */
export const REPORT_EMOJI: Readonly<Record<string, string>> = {
    start_with: "🎯",
    overdue: "🔥",
    due_today: "📅",
    // An empty box: these to-dos are NOT done, so no check mark (MIP-1417).
    todos_today: "⬜",
    todos_earlier: "🕘",
    calendar: "🗓️",
    waiting_on_you: "🙋",
    changed: "🔔",
    waiting_on_others: "⏳",
    gone_quiet: "💤",
    tasks: "🛠️",
    notes: "📝",
    todos_done: "✅",
    messages: "💬",
    looked_at: "👀",
    still_open: "🔓",
    closed: "🎉",
    todos_left: "📌",
    where_it_stands: "📊",
    ready: "🚀",
    blocked: "🚧",
    still_same: "🔁",
    quieted: "🔕",
    comments: "💭",
    items: "📋",
    tidy_first: "🧹",
    tidy_rest: "📋",
    tidy_same: "👯",
    tidy_status: "🚦",
    tidy_dates: "📅",
    tidy_quiet: "💤",
    tidy_no_place: "🧭",
    tidy_q_under_finished: "🚦",
    tidy_q_still_needed: "💤",
    tidy_q_in_progress: "⏳",
    tidy_q_nothing_blocks: "🔓",
    tidy_q_still_waits: "🚧",
    tidy_q_all_done: "🎉",
    tidy_q_due_after_milestone: "📅",
    tidy_q_dates: "🗓️",
    tidy_q_same: "👯",
    tidy_q_no_place: "🧭",
};

const own = (o: object, key: string): boolean => Object.prototype.hasOwnProperty.call(o, key);

// Cut by code point, not UTF-16 unit, so a cap never splits an emoji or a CJK character in two.
const asText = (value: unknown, limit: number): string =>
    typeof value === "string"
        ? Array.from(value.replace(/\s+/g, " ").trim()).slice(0, limit).join("")
        : "";

const asInt = (value: unknown, min: number, max: number): number | null =>
    typeof value === "number" && Number.isInteger(value) && value >= min && value <= max
        ? value
        : null;

const oneOf = <T extends string>(list: readonly T[], value: unknown): T | null =>
    typeof value === "string" && (list as readonly string[]).includes(value) ? (value as T) : null;

/** An emoji and nothing else: pictographs, joiners and variation selectors, a few of them.
 *  A server-supplied "emoji" that is really a word or markup fails this and is replaced by
 *  the table's emoji for the key. */
const EMOJI_PATTERN = /^(?:\p{Extended_Pictographic}|‍|️){1,10}$/u;

/** Emoji an earlier server stamped on a key and that now misleads: reports already stored still
 *  carry them. "To-dos for today" held a green check although those to-dos are unfinished
 *  (MIP-1417), so that pair is drawn with the table's emoji instead. */
const RETIRED_EMOJI: Readonly<Record<string, string>> = { todos_today: "✅", todos_done: "☑️" };

const emojiFor = (key: string | null, supplied: unknown): string => {
    const retired = key !== null && own(RETIRED_EMOJI, key) && RETIRED_EMOJI[key] === supplied;
    if (typeof supplied === "string" && !retired && EMOJI_PATTERN.test(supplied)) return supplied;
    return key !== null && own(REPORT_EMOJI, key) ? REPORT_EMOJI[key] : "";
};

const asKey = (value: unknown): string | null =>
    typeof value === "string" && KEY_PATTERN.test(value) ? value : null;

const asDate = (value: unknown): string | null => {
    if (typeof value !== "string") return null;
    const m = DATE_PATTERN.exec(value);
    if (!m) return null;
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const probe = new Date(Date.UTC(y, mo - 1, d));
    // A real calendar day: `2026-02-31` rolls over to March and is refused.
    return probe.getUTCFullYear() === y &&
        probe.getUTCMonth() === mo - 1 &&
        probe.getUTCDate() === d
        ? value
        : null;
};

const asProject = (value: unknown): ReportProject | null => {
    if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
    const raw = value as Record<string, unknown>;
    const id = asInt(raw.id, 1, Number.MAX_SAFE_INTEGER);
    const name = asText(raw.name, MAX_PROJECT_NAME);
    if (id === null || name === "") return null;
    return { id, name, code: asText(raw.code, MAX_PROJECT_CODE) };
};

const record = (value: unknown): Record<string, unknown> | null =>
    value !== null && typeof value === "object" && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;

const asOther = (value: unknown): ReportOther | null => {
    const raw = record(value);
    const taskId = raw ? asInt(raw.task_id, 1, Number.MAX_SAFE_INTEGER) : null;
    if (raw === null || taskId === null) return null;
    const displayId = asText(raw.display_id, MAX_DISPLAY_ID);
    const title = asText(raw.title, MAX_TEXT);
    if (displayId === "" && title === "") return null;
    const status = oneOf(REPORT_STATUSES, raw.status);
    return {
        taskId,
        displayId,
        title,
        status,
        customStatusId: asInt(raw.custom_status_id, 1, Number.MAX_SAFE_INTEGER),
        link: safeReportLink(raw.link),
    };
};

const STAMP_PATTERN = /^[0-9a-f]{16}$/;

const asStamp = (value: unknown): string =>
    typeof value === "string" && STAMP_PATTERN.test(value) ? value : "";

const asMove = (value: unknown): ReportMove | null => {
    const raw = record(value);
    if (raw === null) return null;
    const who = oneOf(["task", "start", "due", "other", "milestone"] as const, raw.who);
    const field = oneOf(["due_date", "start_date"] as const, raw.field);
    const taskId = asInt(raw.task_id, 1, Number.MAX_SAFE_INTEGER);
    if (who === null || field === null || taskId === null) return null;
    return {
        who,
        field,
        taskId,
        displayId: asText(raw.display_id, MAX_DISPLAY_ID),
        to: asDate(raw.to) ?? "",
        owner: asText(raw.owner, MAX_PROJECT_NAME),
    };
};

/** A button is drawn only when everything it sends is whole. */
const asFix = (value: unknown): ReportFix | null => {
    const raw = record(value);
    if (raw === null) return null;
    const code = oneOf(REPORT_FIX_CODES, raw.code);
    const seen = asStamp(raw.seen);
    const otherSeen = asStamp(raw.other_seen);
    const to = oneOf(REPORT_STATUSES, raw.to);
    const place = record(raw.parent);
    const taskId = place ? asInt(place.task_id, 1, Number.MAX_SAFE_INTEGER) : null;
    const displayId = place ? asText(place.display_id, MAX_DISPLAY_ID) : "";
    const parent =
        taskId !== null && displayId !== ""
            ? { taskId, displayId, title: asText(place?.title, MAX_TEXT) }
            : null;
    const moves = (Array.isArray(raw.moves) ? raw.moves.slice(0, 2) : [])
        .map(asMove)
        .filter((move): move is ReportMove => move !== null);
    if (code === null || seen === "") return null;
    const whole =
        code === "same"
            ? otherSeen !== ""
            : (REPORT_DATE_CODES as readonly string[]).includes(code)
              ? moves.length === 2
              : code === "no_place" || to !== null;
    if (!whole) return null;
    return {
        code,
        seen,
        otherSeen,
        to,
        parent,
        owner: asText(raw.owner, MAX_PROJECT_NAME),
        below: asInt(raw.below, 1, MAX_COUNT) ?? 0,
        milestone: raw.milestone === true,
        moves,
    };
};

const asTidy = (value: unknown): GenosReportV2["tidy"] => {
    const raw = record(value);
    if (raw === null) return null;
    const deeper = record(raw.deeper);
    const skill = deeper && typeof deeper.skill === "string" ? deeper.skill : "";
    const from = deeper ? asInt(deeper.from, 0, MAX_COUNT) : null;
    const to = deeper ? asInt(deeper.to, 0, MAX_COUNT) : null;
    return {
        projectName: asProject(raw.project)?.name ?? "",
        deeper:
            SKILL_PATTERN.test(skill) && from !== null && to !== null ? { skill, from, to } : null,
    };
};

const parseItem = (entry: unknown): ReportItemV2 | null => {
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) return null;
    const raw = entry as Record<string, unknown>;
    const kind = oneOf(REPORT_KINDS, raw.kind);
    const isTask = kind === "task";
    const displayId = isTask ? asText(raw.display_id, MAX_DISPLAY_ID) : "";
    const title = isTask ? asText(raw.title, MAX_TEXT) : "";
    // The line as an older reader shows it; when it is missing a task still has its id and title.
    const text = asText(raw.text, MAX_TEXT) || [displayId, title].filter(Boolean).join(" · ");
    if (text === "") return null;
    const status = isTask ? oneOf(REPORT_STATUSES, raw.status) : null;
    // Positive and a safe integer: the id goes into a URL, so nothing else may reach it.
    const taskId = isTask ? asInt(raw.task_id, 1, Number.MAX_SAFE_INTEGER) : null;
    return {
        text,
        link: safeReportLink(raw.link),
        kind,
        project: isTask ? asProject(raw.project) : null,
        displayId,
        title,
        status,
        statusOther: isTask && status === null ? asText(raw.status, MAX_DISPLAY_ID) : "",
        customStatusId: isTask ? asInt(raw.custom_status_id, 1, Number.MAX_SAFE_INTEGER) : null,
        priority: isTask ? oneOf(REPORT_PRIORITIES, raw.priority) : null,
        dueDate: isTask ? asDate(raw.due_date) : null,
        overdueDays: isTask ? asInt(raw.overdue_days, 1, MAX_OVERDUE_DAYS) : null,
        detail: isTask ? asText(raw.detail, MAX_TEXT) : "",
        taskId,
        why: isTask ? asText(raw.why, MAX_WHY) : "",
        canAnswer: isTask && taskId !== null && raw.can_answer === true,
        other: isTask && taskId !== null ? asOther(raw.other) : null,
        fix: isTask && taskId !== null ? asFix(raw.fix) : null,
    };
};

const parseStats = (value: unknown): ReportStat[] => {
    if (!Array.isArray(value)) return [];
    const seen = new Set<string>();
    const stats: ReportStat[] = [];
    for (const entry of value) {
        if (stats.length >= MAX_STATS) break;
        if (entry === null || typeof entry !== "object") continue;
        const raw = entry as Record<string, unknown>;
        const key = asKey(raw.key);
        const count = asInt(raw.count, 1, MAX_COUNT);
        // Each key once, and a 0 is never sent.
        if (key === null || count === null || seen.has(key)) continue;
        seen.add(key);
        stats.push({ key, count, emoji: emojiFor(key, raw.emoji) });
    }
    return stats;
};

/** Whether a body is a typed report the rich card reads: `version` exactly 2. A later version
 *  may change the shape, and reading it as 2 could draw "all clear" for a report that is not,
 *  so it falls back to the plain card, which every version keeps working through `text`. */
export const isReportV2 = (itemBody: unknown): boolean => {
    if (itemBody === null || typeof itemBody !== "object" || Array.isArray(itemBody)) return false;
    const version = (itemBody as Record<string, unknown>).version;
    return version === 2;
};

/** The typed report in an inbox item's body, or null when the body is not a version-2 report. */
export const parseGenosReportV2 = (itemBody: unknown): GenosReportV2 | null => {
    if (!isReportV2(itemBody)) return null;
    const body = itemBody as Record<string, unknown>;
    const rawSections = Array.isArray(body.sections) ? body.sections.slice(0, MAX_SECTIONS) : [];
    const sections: ReportSectionV2[] = [];
    for (const raw of rawSections) {
        if (raw === null || typeof raw !== "object" || Array.isArray(raw)) continue;
        const section = raw as Record<string, unknown>;
        const rawItems = Array.isArray(section.items) ? section.items.slice(0, MAX_ITEMS) : [];
        const items: ReportItemV2[] = [];
        for (const entry of rawItems) {
            const item = parseItem(entry);
            if (item) items.push(item);
        }
        if (items.length === 0) continue;
        const key = asKey(section.key);
        sections.push({
            heading: asText(section.heading, MAX_HEADING),
            key,
            emoji: emojiFor(key, section.emoji),
            items,
            total: asInt(section.total, 1, MAX_COUNT),
        });
    }
    return {
        title: asText(body.title, 200),
        summary: asText(body.text, 280),
        stats: parseStats(body.stats),
        sections,
        tidy: asTidy(body.tidy),
    };
};

/** A tidy report's section whose heading is the question its lines ask. */
export const isQuestion = (section: ReportSectionV2): boolean =>
    section.key?.startsWith("tidy_q_") ?? false;
