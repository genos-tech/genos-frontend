// MIP-2877: "today" and "yesterday" are the viewer's calendar days, in any zone and at any hour.
// The zone is forced per case with `process.env.TZ` (Node re-reads it on assignment).
import { afterEach, describe, expect, it, vi } from "vitest";

import { getMessages } from "../i18n/getMessages";
import { extractMMDD, extractShortTime } from "../utils/dateUtils";

const originalTz = process.env.TZ;

afterEach(() => {
    vi.useRealTimers();
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
});

const at = (zone: string, now: [number, number, number, number, number]) => {
    process.env.TZ = zone;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(...now));
};

describe.each(["Asia/Tokyo", "America/Los_Angeles", "UTC"])("in %s", (zone) => {
    it.each([
        [0, 30],
        [8, 59],
        [23, 30],
    ])("a message from just now reads as the clock at %i:%i", (hour, minute) => {
        at(zone, [2026, 11, 6, hour, minute]);
        const sent = new Date(2026, 11, 6, hour, minute - 5).toISOString();
        const clock = `${String(hour).padStart(2, "0")}:${String(minute - 5).padStart(2, "0")}`;
        expect(extractShortTime(sent)).toBe(clock);
        // The API's task comments say "+00:00" with a space instead of "Z".
        expect(extractShortTime(sent.replace("T", " ").replace("Z", "+00:00"))).toBe(clock);
    });
});

describe("across a daylight-saving change", () => {
    // Los Angeles: Mar 8 2026 has 23 hours, Nov 1 2026 has 25.
    it.each([
        [2, 8],
        [10, 1],
    ])("the day before is still yesterday (month %i, day %i)", (month, day) => {
        at("America/Los_Angeles", [2026, month, day + 1, 12, 0]);
        const sent = new Date(2026, month, day, 12, 0).toISOString();
        expect(extractMMDD(sent)).toBe(getMessages().app.dates.yesterday);
    });
});
