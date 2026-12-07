import { describe, expect, it } from "vitest";

import { ar } from "../i18n/locales/ar";
import { en } from "../i18n/locales/en";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";

const KEYS = [
    "warnTitle",
    "warnManagers",
    "warnPrivate",
    "warnAnyone",
    "warnNames",
    "warnNamesMore",
    "warnNoOwner",
    "warnAction",
] as const;

type Catalog = {
    common?: { groupLinks?: Partial<Record<(typeof KEYS)[number], string>> };
};

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(",");

describe("group link warning wording (MIP-2976)", () => {
    const locales: Record<string, Catalog> = { en, ja, fr, es, zh, hi, ar };
    for (const [name, loc] of Object.entries(locales)) {
        it(`${name} has every sentence with the same placeholders as English`, () => {
            const s = loc.common?.groupLinks ?? {};
            for (const k of KEYS) {
                expect(typeof s[k], `${name}.${k}`).toBe("string");
                const sentence = s[k] ?? "";
                expect(sentence.length).toBeGreaterThan(0);
                expect(placeholders(sentence), `${name}.${k}`).toBe(
                    placeholders(en.common.groupLinks[k])
                );
            }
        });
    }
});
