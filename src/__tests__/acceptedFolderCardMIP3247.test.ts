/**
 * An accepted shared note folder is listed under the Notes sidebar's "Shared with me"
 * section, so the Inbox card has to name that section, in each language's own words.
 */
import { describe, expect, it } from "vitest";

import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";

const LOCALES = { en, ja, zh, es, fr, hi, ar } as const;

describe("accepted note folder card (MIP-3247)", () => {
    it.each(Object.keys(LOCALES) as Array<keyof typeof LOCALES>)(
        "%s names the section the folder is in",
        (name) => {
            const section = LOCALES[name].notes?.sidebar?.sharedNotes;
            expect(section).toBeTruthy();
            expect(LOCALES[name].inbox?.crossTeam?.acceptedIn?.note_folder).toContain(section);
        }
    );
});
