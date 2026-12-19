/**
 * MIP-3412: the Upcoming row's strings exist in all seven locales, each plural form renders,
 * and none of them is left as English by accident.
 */
import { describe, expect, it } from "vitest";

import { fmt } from "../i18n";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";

type Copy = { title: string; days: string; todos: string };
const upcoming = (c: unknown): Copy | undefined =>
    (c as { chat?: { todoPane?: { upcoming?: Copy } } }).chat?.todoPane?.upcoming;

const OTHERS = { ar, es, fr, hi, ja, zh } as const;

describe("Upcoming row copy (MIP-3412)", () => {
    it("is in English", () => {
        expect(upcoming(en)).toEqual({
            title: "Upcoming",
            days: "{count, plural, one {# day} other {# days}}",
            todos: "{count, plural, one {# to-do} other {# to-dos}}",
        });
        expect(fmt(upcoming(en)!.days, { count: 1 })).toBe("1 day");
        expect(fmt(upcoming(en)!.days, { count: 5 })).toBe("5 days");
    });

    for (const [name, catalog] of Object.entries(OTHERS)) {
        it(`has every key in ${name}, different from English, with the count filled in`, () => {
            const copy = upcoming(catalog);
            expect(copy, `${name} chat.todoPane.upcoming`).toBeDefined();
            for (const key of ["title", "days", "todos"] as const) {
                const value = copy![key];
                expect(typeof value, `${name} ${key}`).toBe("string");
                expect(value.trim().length, `${name} ${key}`).toBeGreaterThan(0);
                expect(value, `${name} ${key} is English`).not.toBe(upcoming(en)![key]);
            }
            // 3 reaches the "few" form in Arabic; 12 the "many" form.
            for (const count of [1, 2, 3, 12]) {
                expect(fmt(copy!.days, { count })).not.toContain("{");
                expect(fmt(copy!.todos, { count })).not.toContain("{");
            }
            expect(fmt(copy!.days, { count: 12 })).toContain("12");
        });
    }
});
