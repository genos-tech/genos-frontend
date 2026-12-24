const DAY = 24 * 60 * 60 * 1000;

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

/** When the team should have answered: 24 hours after the report, "tomorrow 9:32" in the reader's
 *  language. Null once that has passed. */
export const answerDeadline = (createdAt: string, locale: string, now = new Date()) => {
    const due = new Date(new Date(createdAt).getTime() + DAY);
    if (!(due > now)) return null;
    const days = Math.round((startOfDay(due).getTime() - startOfDay(now).getTime()) / DAY);
    const day = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(days, "day");
    return `${day} ${due.toLocaleTimeString(locale, { timeStyle: "short" })}`;
};
