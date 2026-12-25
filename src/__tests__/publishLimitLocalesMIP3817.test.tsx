/**
 * A publish refused for the daily or the total limit says so in the chosen language (MIP-3817),
 * in the Hub dialog and in the skill editor's notice.
 */
import { describe, expect, it } from "vitest";

import { publishServerText, SERVER_SENTENCES } from "../features/genos/skills/publishServerText";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";

const CATALOGS = { en, ja, es, fr, zh, ar, hi } as const;

/** As genos-api `services/skills/hub.py` writes them. */
const LIMITS = [
    ["dayLimit", "You can publish 5 times a day. Try again tomorrow.", "5"],
    ["publicLimit", "You can have 50 public skills. Make one private first.", "50"],
] as const;

describe.each(Object.keys(CATALOGS) as Array<keyof typeof CATALOGS>)("in %s", (locale) => {
    it.each(LIMITS)("shows %s with its number", (key, sentence, count) => {
        const words = CATALOGS[locale].settings!.genosSkills!.hub!.publish!.server!;
        const shown = publishServerText(sentence, words as never);
        expect(shown).toBe(words[key]!.replace("{count}", count));
        expect(shown).toContain(count);
        if (locale === "en") expect(shown).toBe(sentence);
        else expect(shown).not.toBe(sentence);
        expect(SERVER_SENTENCES[key].replace("{count}", count)).toBe(sentence);
    });
});
