/**
 * MIP-3224: a project sets its own working days, so no explanation in the schedule views may name
 * fixed days.
 */
import { describe, expect, it } from "vitest";

import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";

const DAY_NAMES = {
    en: /Monday|Friday/,
    ar: /الاثنين|الإثنين|الجمعة/,
    es: /lunes|viernes/,
    fr: /lundi|vendredi/,
    hi: /सोम|शुक्र/,
    ja: /月曜|金曜|月〜金/,
    zh: /周[一五]|星期[一五]/,
};

describe("schedule view explanations", () => {
    it.each(Object.entries({ en, ar, es, fr, hi, ja, zh }))(
        "name no fixed days (%s)",
        (code, t) => {
            const { diagram } = (t as typeof en).tasks;
            for (const words of [
                diagram.projectRunway.tips.finish,
                diagram.lineMap.summary.hint,
                diagram.tips.landsDue,
            ]) {
                expect(words).not.toMatch(DAY_NAMES[code as keyof typeof DAY_NAMES]);
            }
        }
    );
});
