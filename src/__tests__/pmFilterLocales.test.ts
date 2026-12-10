/**
 * The project chat's card filter (`chat.pmFilter`, MIP-3053) in all seven locales.
 *
 * `DeepPartial<Messages>` lets a locale leave a key out and quietly show English, so these read the
 * RAW catalogs and compare every leaf of the English block with each of the other six.
 */
import { describe, expect, it } from "vitest";

import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";

const OTHERS = { ar, es, fr, hi, ja, zh } as const;

const leaves = (node: unknown, prefix = "", out: Record<string, string> = {}) => {
    for (const [k, v] of Object.entries((node ?? {}) as Record<string, unknown>)) {
        const path = prefix ? `${prefix}.${k}` : k;
        if (v && typeof v === "object") leaves(v, path, out);
        else out[path] = String(v);
    }
    return out;
};
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)/g)].map((m) => m[1]).sort();

const EN = leaves((en.chat as { pmFilter?: unknown }).pmFilter);

/** Words the glossary keeps as they are in a language (`Sprint` in Spanish and French). */
const SAME_AS_ENGLISH_OK: Record<string, string[]> = {
    es: ["panel.sprint"],
    fr: ["panel.sprint"],
};

describe("chat.pmFilter: every locale has every English key", () => {
    it("English has the block, with the keys the UI reads", () => {
        for (const key of [
            "button",
            "presets.all",
            "presets.mine",
            "presets.open",
            "presets.mineOpen",
            "customize",
            "summary",
            "emptyTitle",
            "panel.title",
            "panel.role.assignee",
            "panel.role.mentioned",
            "panel.apply",
        ]) {
            expect(EN[key], key).toBeTruthy();
        }
    });

    for (const [name, catalog] of Object.entries(OTHERS)) {
        const L = leaves((catalog as { chat?: { pmFilter?: unknown } }).chat?.pmFilter);

        it(`${name} is missing no chat.pmFilter key`, () => {
            const missing = Object.keys(EN).filter((k) => !(k in L) || L[k].trim() === "");
            expect(missing, `${name} lacks ${missing.length} keys`).toEqual([]);
        });

        it(`${name} has no key English does not`, () => {
            expect(Object.keys(L).filter((k) => !(k in EN))).toEqual([]);
        });

        it(`${name} keeps every placeholder`, () => {
            for (const [key, english] of Object.entries(EN)) {
                expect(placeholders(L[key] ?? ""), `${name} ${key}`).toEqual(
                    placeholders(english)
                );
            }
        });

        it(`${name} translates it, rather than repeating the English`, () => {
            const same = Object.keys(EN).filter(
                (k) => L[k] === EN[k] && !(SAME_AS_ENGLISH_OK[name] ?? []).includes(k)
            );
            expect(same, `${name} repeats English for ${same.join(", ")}`).toEqual([]);
        });
    }

    it("the summary carries the two counts in every locale", () => {
        for (const [name, catalog] of Object.entries({ en, ...OTHERS })) {
            const summary = (catalog as { chat: { pmFilter: { summary: string } } }).chat.pmFilter
                .summary;
            expect(summary, name).toContain("{shown}");
            expect(summary, name).toContain("{total}");
        }
    });
});
