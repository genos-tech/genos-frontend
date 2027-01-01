import type { Locale } from "../../../i18n";
import { parseServerTime } from "../../tasks/utils/relativeAge";

/** "09:40" for a time of today, else the date ("Dec 30"), in the app's language. */
export const clockOrDate = (value: string, locale: Locale, now: number = Date.now()): string => {
    const ms = parseServerTime(value);
    if (ms === null) return "";
    const at = new Date(ms);
    return at.toDateString() === new Date(now).toDateString()
        ? at.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })
        : at.toLocaleDateString(locale, { month: "short", day: "numeric" });
};

/** A due date (`YYYY-MM-DD`) as "Dec 30". Read as a calendar date, not a moment. */
export const dueLabel = (date: string, locale: Locale): string => {
    const [year, month, day] = date.slice(0, 10).split("-").map(Number);
    if (!year || !month || !day) return date;
    return new Date(year, month - 1, day).toLocaleDateString(locale, {
        month: "short",
        day: "numeric",
    });
};

/** Whole minutes since `value`, never negative. */
export const minutesSince = (value: string, now: number = Date.now()): number => {
    const ms = parseServerTime(value);
    return ms === null ? 0 : Math.max(0, Math.floor((now - ms) / 60_000));
};
