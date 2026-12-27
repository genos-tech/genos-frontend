/** The next dates and the words of a repeat (MIP-4106): the same rules as the server's. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    taskRepeatNoticeBody,
    taskRepeatNoticeHref,
} from "../features/inbox/components/taskRepeatNotice";
import { datesAfter, nextDates } from "../features/tasks/repeat/repeatDates";
import { markWords, ruleWords } from "../features/tasks/repeat/repeatWords";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";
import type { RepeatRule, TaskRepeatProps } from "../types/tasks";

const rule = (over: Partial<RepeatRule>): RepeatRule => ({
    frequency: "daily",
    weekdays: [],
    monthDay: null,
    daysBefore: 0,
    ...over,
});

beforeEach(() => void vi.useFakeTimers({ now: new Date("2026-12-26T12:00:00Z") }));
afterEach(() => void vi.useRealTimers());

describe("dates", () => {
    it("a short month uses its last day, a leap year included", () => {
        const last = rule({ frequency: "monthly", monthDay: 31 });
        expect(datesAfter(last, "2027-01-31", 3)).toEqual([
            "2027-02-28",
            "2027-03-31",
            "2027-04-30",
        ]);
        expect(datesAfter(last, "2028-01-31", 1)).toEqual(["2028-02-29"]);
    });

    it("weekdays skip the weekend, weekly uses the picked days (0 = Monday)", () => {
        expect(datesAfter(rule({ frequency: "weekdays" }), "2026-12-25", 2)).toEqual([
            "2026-12-28",
            "2026-12-29",
        ]);
        expect(
            datesAfter(rule({ frequency: "weekly", weekdays: [0, 6] }), "2026-12-26", 3)
        ).toEqual(["2026-12-27", "2026-12-28", "2027-01-03"]);
    });

    it("a new repeat starts after the task's due date, and never in the past", () => {
        const monthly = rule({ frequency: "monthly", monthDay: 25 });
        expect(nextDates(monthly, "2027-02-25", null, 1)).toEqual(["2027-03-25"]);
        expect(nextDates(monthly, "2026-08-25", null, 1)).toEqual(["2027-01-25"]);
        // Today still counts.
        expect(nextDates(rule({}), "2026-12-01", null, 1)).toEqual(["2026-12-26"]);
    });

    it("a changed rule goes on from the newest task, not from the one on screen", () => {
        const repeat = {
            ...rule({ frequency: "monthly", monthDay: 25 }),
            date: "2026-11-25",
            nextDate: "2027-02-25",
            timeZone: "UTC",
        } as TaskRepeatProps;
        // The newest task is January's, already created.
        expect(nextDates(rule({ frequency: "monthly", monthDay: 28 }), "", repeat, 1)).toEqual([
            "2027-01-28",
        ]);
    });
});

const CATALOGS = { en, ja, zh, es, fr, hi, ar } as unknown as Record<string, typeof en>;

describe("words", () => {
    it("says the rule in English", () => {
        const s = en.tasks.repeat;
        const say = (over: Partial<RepeatRule>) => ruleWords(rule(over), s, "en");
        expect(say({})).toBe("Daily");
        expect(say({ frequency: "weekly", weekdays: [3, 0] })).toBe("Weekly on Mon, Thu");
        expect(say({ frequency: "monthly", monthDay: 1 })).toBe("Monthly on the 1st");
        expect(say({ frequency: "monthly", monthDay: 12 })).toBe("Monthly on the 12th");
        expect(say({ frequency: "monthly", monthDay: 23 })).toBe("Monthly on the 23rd");
        const paused = { ...rule({}), id: 1, date: null, state: "paused" as const };
        expect(markWords(paused, s, "en")).toBe("Daily (paused)");
    });

    it.each(Object.keys(CATALOGS))("%s has every text, with the same placeholders", (locale) => {
        const names = (text: string) => [...new Set(text.match(/\{(\w+)/g))].sort();
        const english = { ...en.tasks.repeat, ...en.inbox.taskRepeat } as Record<string, string>;
        const own = {
            ...CATALOGS[locale].tasks.repeat,
            ...CATALOGS[locale].inbox.taskRepeat,
        } as Record<string, string>;
        expect(Object.keys(own).sort()).toEqual(Object.keys(english).sort());
        for (const key of Object.keys(english)) {
            const wanted = names(english[key]);
            // A language without plurals writes {count} alone.
            expect(names(own[key]), `${locale} ${key}`).toEqual(wanted);
        }
    });
});

describe("the Inbox notice", () => {
    const notice = (reason: string) => ({
        itemType: 0,
        itemOptionals: {
            kind: "task_repeat",
            reason,
            project_id: 3,
            task_id: 41,
            task_title: "Invoices",
        },
    });
    const text = (reason: string, t: typeof en) =>
        taskRepeatNoticeBody(notice(reason), t)?.map((block) => block.content[0].text);

    it("is said in the reader's language", () => {
        expect(text("no_assignee", en)).toEqual([
            "A repeating task has no assignee",
            "The assignee of “Invoices” left. New tasks have no assignee until you choose one.",
        ]);
        expect(text("plan", fr as unknown as typeof en)?.[1]).toContain("« Invoices »");
    });

    it("shows the stored text for a reason it does not know, and leaves other notices alone", () => {
        expect(taskRepeatNoticeBody(notice("something_new"), en)).toBeNull();
        const other = { itemType: 0, itemOptionals: { kind: "core_trial_notice" } };
        expect(taskRepeatNoticeBody(other, en)).toBeNull();
        expect(taskRepeatNoticeHref(other)).toBeNull();
    });

    it("links its task, but not when the tasks are gone", () => {
        expect(taskRepeatNoticeHref(notice("too_many_open"))).toBe(
            "/workspace/tasks/project/3/task/41"
        );
        expect(taskRepeatNoticeHref(notice("no_tasks"))).toBeNull();
    });
});
