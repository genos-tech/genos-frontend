/**
 * One name for one relation (MIP-3159): the schedule views say Blocked by / Blocking, as the task
 * page does, in every language. "Waiting" stays only as the name of a status.
 */
import { describe, expect, it } from "vitest";

import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";

const leaves = (node: unknown): string[] =>
    typeof node === "string" ? [node] : Object.values(node ?? {}).flatMap(leaves);

/** "Waits on ..." and "holds up ..." with an object, per language. */
const RETIRED = {
    en: /wait(s|ing)? on|hold(s|ing)? up|held up/i,
    ja: /を待っ|待っている|待ち先|待ち合|を止めて/,
    zh: /等待 ?[{“]|在等待未|相互等待|拖住 /,
    es: /esperan? a |se esperan|retiene a/i,
    fr: /n’attend|s’attend|attend \{|retient \{/i,
    hi: /का इंतज़ार कर|की प्रतीक्षा कर/,
    ar: /تنتظر \{|ينتظر بعضها|تعطّل/,
};
const LOCALES = { en, ja, zh, es, fr, hi, ar };

describe("the schedule views' words for a link", () => {
    it.each(Object.keys(LOCALES) as Array<keyof typeof LOCALES>)(
        "has no second name for Blocked by in %s",
        (locale) => {
            const words = leaves(LOCALES[locale].tasks?.diagram);
            expect(words.length).toBeGreaterThan(100);
            expect(words.filter((w) => RETIRED[locale].test(w))).toEqual([]);
        }
    );

    it("uses a noun for the two Japanese headings, as chat does", () => {
        expect(ja.tasks?.dependencies?.blockedByLabel).toBe("ブロック元");
        expect(ja.tasks?.dependencies?.blockingLabel).toBe("ブロック先");
    });
});
