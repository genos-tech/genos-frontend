// The dates of a repeat, for the preview in its panel (MIP-4106). The server decides which tasks
// it creates (`services/task_repeats.py` in genos-api); this follows the same rules, so the panel
// can say what a rule means before it is saved. A date is a "YYYY-MM-DD" text, counted in UTC:
// no time zone and no clock change can move it.

import type { RepeatRule, TaskRepeatProps } from "../../../types/tasks";
import { getFormattedDateStr } from "../../../utils/dateUtils";

const DAY_MS = 86_400_000;

const toMs = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);
const toIso = (ms: number): string => getFormattedDateStr(new Date(ms));

export const addDays = (iso: string, days: number): string => toIso(toMs(iso) + days * DAY_MS);

/** 0 = Monday ... 6 = Sunday. */
export const weekdayOf = (iso: string): number => (new Date(toMs(iso)).getUTCDay() + 6) % 7;

export const monthDayOf = (iso: string): number => Number(iso.slice(8, 10));

/** Today, where the repeat lives (its time zone), or where this device is. */
export const todayIn = (timeZone?: string): string => {
    const parts = (zone?: string) =>
        // Sweden writes a date as YYYY-MM-DD.
        new Intl.DateTimeFormat("sv-SE", { timeZone: zone, dateStyle: "short" }).format(
            new Date()
        );
    try {
        return parts(timeZone || undefined);
    } catch {
        return parts();
    }
};

/** Does the rule have a date on this day? A month that is too short uses its last day. */
const isOn = (rule: RepeatRule, iso: string): boolean => {
    switch (rule.frequency) {
        case "daily":
            return true;
        case "weekdays":
            return weekdayOf(iso) < 5;
        case "weekly":
            return rule.weekdays.includes(weekdayOf(iso));
        case "monthly": {
            const lastDay = monthDayOf(addDays(iso, 1)) === 1;
            const day = monthDayOf(iso);
            return day === rule.monthDay || (lastDay && day < (rule.monthDay ?? 0));
        }
    }
};

/** The rule is complete enough to have dates. */
export const isWholeRule = (rule: RepeatRule): boolean =>
    rule.frequency === "weekly"
        ? rule.weekdays.length > 0
        : rule.frequency !== "monthly" ||
          (Number.isInteger(rule.monthDay) && rule.monthDay! >= 1 && rule.monthDay! <= 31);

// Two dates of a rule are at most 31 days apart; one more day covers both ends.
const WINDOW = 32;

/** The rule's first `count` dates after `after`. */
export const datesAfter = (rule: RepeatRule, after: string, count: number): string[] => {
    if (!isWholeRule(rule)) return [];
    const dates: string[] = [];
    for (let i = 1; i <= WINDOW * count && dates.length < count; i += 1) {
        const day = addDays(after, i);
        if (isOn(rule, day)) dates.push(day);
    }
    return dates;
};

const lastBefore = (rule: RepeatRule, before: string): string | null => {
    for (let i = 1; i <= WINDOW; i += 1) {
        const day = addDays(before, -i);
        if (isOn(rule, day)) return day;
    }
    return null;
};

/**
 * The due dates of the next tasks under `rule`: the first ones after the newest task of the
 * repeat that have not passed. `repeat` is the one the task has now, if any; the newest task may
 * be another one than the task on screen, and `nextDate` tells how far the repeat has come.
 */
export const nextDates = (
    rule: RepeatRule,
    dueDate: string,
    repeat: TaskRepeatProps | null,
    count: number
): string[] => {
    const today = todayIn(repeat?.timeZone);
    const from = [
        addDays(today, -1),
        repeat ? repeat.date : dueDate || today,
        repeat?.nextDate ? lastBefore(repeat, repeat.nextDate) : null,
    ].filter((d): d is string => !!d);
    return datesAfter(rule, from.sort()[from.length - 1], count);
};
