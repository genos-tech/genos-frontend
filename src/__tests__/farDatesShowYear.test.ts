/**
 * "Due Dec 12" must not stand for next December: a date far off and in another year carries its
 * year. Near dates stay short, also across New Year.
 */
import { describe, expect, it } from "vitest";

import { formatMonthDay } from "../utils/calendarDate";

const now = new Date(2026, 11, 12, 12);

describe("formatMonthDay with the year", () => {
    it("adds the year to a date far ahead in another year", () => {
        expect(formatMonthDay("2027-12-12", "en", now)).toBe("Dec 12, 2027");
        expect(formatMonthDay("2027-12-12", "ja", now)).toBe("2027年12月12日");
    });

    it("stays short near today, on both sides of New Year", () => {
        expect(formatMonthDay("2027-01-11", "en", now)).toBe("Jan 11");
        expect(formatMonthDay("2027-06-09", "en", now)).toBe("Jun 9");
        expect(formatMonthDay("2025-12-30", "en", new Date(2026, 0, 2))).toBe("Dec 30");
    });

    it("leaves past dates as they are", () => {
        expect(formatMonthDay("2025-03-01", "en", now)).toBe("Mar 1");
    });

    it("stays short anywhere within this year", () => {
        expect(formatMonthDay("2026-01-01", "en", now)).toBe("Jan 1");
    });
});
