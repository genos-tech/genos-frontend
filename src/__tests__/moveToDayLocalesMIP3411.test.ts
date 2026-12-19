/**
 * MIP-3411: the "Move to a day…" strings (menu row, calendar, toast) exist in all seven
 * locales. A locale that FORGOT a key type-checks and quietly shows English (the loader merges
 * missing keys onto it), so these read the raw catalogs.
 */
import { describe, expect, it } from "vitest";

import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";

const OTHERS = { ja, es, fr, zh, ar, hi } as const;
const KEYS = [
    "menu",
    "title",
    "currentDay",
    "today",
    "previousMonth",
    "nextMonth",
    "moved",
    "show",
    "failed",
] as const;

type Catalog = { chat?: { todoPane?: { moveToDay?: Record<string, string> } } };
const strings = (c: Catalog) => c.chat?.todoPane?.moveToDay ?? {};

describe("move to a day strings", () => {
    it("English has all of them, and the toast keeps its {day} slot", () => {
        for (const key of KEYS) expect(strings(en as Catalog)[key], key).toBeTruthy();
        expect(strings(en as Catalog).moved).toContain("{day}");
    });

    for (const [name, catalog] of Object.entries(OTHERS)) {
        it(`${name} has all of them, translated, with the {day} slot`, () => {
            const english = strings(en as Catalog);
            for (const key of KEYS) {
                const value = strings(catalog as Catalog)[key];
                expect(value, `${name}.${key}`).toBeTruthy();
                expect(value, `${name}.${key} is the English text`).not.toBe(english[key]);
            }
            expect(strings(catalog as Catalog).moved).toContain("{day}");
        });
    }
});
