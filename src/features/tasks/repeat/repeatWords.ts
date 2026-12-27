// A repeat's rule and dates in the reader's language (MIP-4106).

import { fmt } from "../../../i18n";
import type { TasksMessages } from "../../../i18n/sections/tasks";
import type { RepeatRule, TaskRepeatRowProps } from "../../../types/tasks";
import { weekdayName } from "../../schedules/scheduleFormat";

export type RepeatStrings = TasksMessages["tasks"]["repeat"];

/** "25th", only in English; the other languages write the number into their own sentence. */
const dayOfMonth = (day: number, locale: string): string => {
    if (!locale.startsWith("en")) return String(day);
    const ending = { one: "st", two: "nd", few: "rd", other: "th", zero: "th", many: "th" };
    return `${day}${ending[new Intl.PluralRules("en", { type: "ordinal" }).select(day)]}`;
};

/** "Monthly on the 25th", "Weekly on Mon, Thu". */
export const ruleWords = (rule: RepeatRule, s: RepeatStrings, locale: string): string => {
    switch (rule.frequency) {
        case "daily":
            return s.daily;
        case "weekdays":
            return s.ruleWeekdays;
        case "weekly": {
            const days = [...rule.weekdays]
                .sort((a, b) => a - b)
                .map((day) => weekdayName(day, locale, "short"));
            return fmt(s.ruleWeekly, { days: days.join(s.listComma) });
        }
        case "monthly":
            return fmt(s.ruleMonthly, { day: dayOfMonth(rule.monthDay ?? 1, locale) });
    }
};

/** What the small mark in a list says. */
export const markWords = (
    repeat: TaskRepeatRowProps,
    s: RepeatStrings,
    locale: string
): string => {
    const rule = ruleWords(repeat, s, locale);
    return repeat.state === "paused" ? fmt(s.markPaused, { rule }) : rule;
};

const format = (iso: string, locale: string, options: Intl.DateTimeFormatOptions): string =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(
        new Date(`${iso}T00:00:00Z`)
    );

/** "Mon, Jan 25, 2027". */
export const longDate = (iso: string, locale: string): string =>
    format(iso, locale, { weekday: "short", day: "numeric", month: "short", year: "numeric" });

/** "Feb 25". */
export const shortDate = (iso: string, locale: string): string =>
    format(iso, locale, { day: "numeric", month: "short" });
