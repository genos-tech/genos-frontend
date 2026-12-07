import type { Locale } from "../../i18n";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "2 hours ago", "yesterday", and from a week on the date, in the app's language. */
export const formatPasskeyWhen = (iso: string, locale: Locale, now: number = Date.now()) => {
    const then = Date.parse(iso);
    if (Number.isNaN(then)) return "";
    const age = Math.max(0, now - then);
    if (age >= 7 * DAY) {
        return new Date(then).toLocaleDateString(locale, { dateStyle: "medium" });
    }
    const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
    if (age < MINUTE) return relative.format(0, "second");
    if (age < HOUR) return relative.format(-Math.floor(age / MINUTE), "minute");
    if (age < DAY) return relative.format(-Math.floor(age / HOUR), "hour");
    return relative.format(-Math.floor(age / DAY), "day");
};
