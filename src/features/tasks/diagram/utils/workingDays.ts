// A project's working days and the day arithmetic that follows from them (MIP-3182). Days are
// epoch day numbers (days since 1970-01-01, read as UTC: no instant, so no time zone applies).
// Nothing here moves a date a person set: a due date may fall on any day, and counts to the end
// of that day.

/** ISO weekdays the project works: 1 = Monday ... 7 = Sunday. */
export type WorkingDays = readonly number[];

export const DEFAULT_WORKING_DAYS: WorkingDays = [1, 2, 3, 4, 5];

const floorDiv = (a: number, b: number): number => Math.floor(a / b);

// Epoch day 4 is a Monday: `(n + 3) mod 7` is 0 for Monday ... 6 for Sunday.
const weekOf = (n: number): number => floorDiv(n + 3, 7);
const dayInWeek = (n: number): number => n + 3 - weekOf(n) * 7;

/** Sorted, each of 1-7 once; Monday to Friday when nothing usable is given. */
export const cleanWorkingDays = (days: WorkingDays | null | undefined): WorkingDays => {
    const out = [1, 2, 3, 4, 5, 6, 7].filter((d) => days?.includes(d));
    return out.length > 0 ? out : DEFAULT_WORKING_DAYS;
};

export const isWorkingDay = (
    day: number,
    workingDays: WorkingDays = DEFAULT_WORKING_DAYS
): boolean => workingDays.includes(dayInWeek(day) + 1);

export const workCalendar = (workingDays?: WorkingDays | null) => {
    const days = cleanWorkingDays(workingDays);
    const perWeek = days.length;
    const isWorkday = (n: number): boolean => isWorkingDay(n, days);
    /** Working days up to and including day n, counted from the epoch. */
    const upTo = (n: number): number => {
        const last = dayInWeek(n) + 1;
        return weekOf(n) * perWeek + days.filter((d) => d <= last).length;
    };
    const nth = (count: number): number => {
        const w = floorDiv(count - 1, perWeek);
        return w * 7 - 3 + days[count - 1 - w * perWeek] - 1;
    };
    /** `k` working days after day `n` (before it for negative `k`); `k` = 0 is `n` itself. */
    const add = (n: number, k: number): number => {
        if (k === 0) return n;
        if (k > 0) return nth(upTo(n) + k);
        return nth(upTo(n) - (isWorkday(n) ? 1 : 0) + k + 1);
    };
    return {
        isWorkday,
        add,
        /** `n` when it is a working day, else the next one. */
        next: (n: number): number => (isWorkday(n) ? n : add(n, 1)),
        /** `n` when it is a working day, else the one before. */
        previous: (n: number): number => (isWorkday(n) ? n : add(n, -1)),
        /**
         * Working days of room from day `a` to day `b`, negative when `b` is the earlier. An
         * `a` after `b` is never "0": ending on a day off past the date is still a day over.
         */
        spare: (a: number, b: number): number => {
            const count = upTo(b) - upTo(a);
            return a > b && count === 0 ? -1 : count;
        },
    };
};
