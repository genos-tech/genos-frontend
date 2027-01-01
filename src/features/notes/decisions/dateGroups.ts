import { fmt } from "../../../i18n";

// MIP-4235: the list's headings by time: this week, earlier in this month, then month by month.

/** Monday 00:00 of the week `now` is in. */
const weekStart = (now: Date): Date => {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    return start;
};

export const groupLabel = (
    date: Date,
    now: Date,
    locale: string,
    strings: { thisWeek: string; earlierIn: string }
): string => {
    if (date >= weekStart(now)) return strings.thisWeek;
    if (date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth()) {
        return fmt(strings.earlierIn, {
            month: new Intl.DateTimeFormat(locale, { month: "long" }).format(date),
        });
    }
    return new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(date);
};

/** "11 Mar", with the year when it is not this one. */
export const rowDate = (date: Date, now: Date, locale: string): string =>
    new Intl.DateTimeFormat(locale, {
        day: "numeric",
        month: "short",
        ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
    }).format(date);
