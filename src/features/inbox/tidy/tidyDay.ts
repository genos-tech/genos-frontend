// A day on a tidy report's button or result: "Jan 10", with the year only when it is another one.

export const tidyDay = (iso: string, todayIso: string, locale: string): string => {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(locale, {
        month: "short",
        day: "numeric",
        ...(y === Number(todayIso.slice(0, 4)) ? {} : { year: "numeric" }),
    });
};
