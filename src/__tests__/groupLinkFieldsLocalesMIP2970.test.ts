/** MIP-2970: every new group-link sentence exists in all seven locales, keeps its placeholders. */
import { describe, expect, it } from "vitest";

import { ar } from "../i18n/locales/ar";
import { common as en } from "../i18n/locales/en/common";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";

const KEYS = [
    "lockPrivateNamed",
    "lockWriteNamed",
    "lockNamed",
    "lockUnnamed",
    "lockUnlinkHint",
    "privateTag",
    "suspendedTag",
    "suspendedLeft",
    "suspendedLost",
    "suspendedNote",
    "reconfirm",
    "reconfirmFailed",
    "whoCanChange",
    "whoAnyone",
    "whoOwners",
    "whoManagers",
    "whoTeamAdmins",
    "whoEditorsNot",
    "refusalLocked",
    "refusalNotOwner",
] as const;

const english = en.groupLinks as Record<string, string>;
const locales: Record<string, unknown> = { ja, es, fr, zh, ar, hi };
const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(",");

describe("group link fields: locale completeness (MIP-2970)", () => {
    for (const [name, loc] of Object.entries(locales)) {
        it(`${name} has every key with the same placeholders as English`, () => {
            const block = (loc as { common: { groupLinks: Record<string, string> } }).common
                .groupLinks;
            for (const key of KEYS) {
                expect(block[key], `${name}.${key}`).toBeTruthy();
                expect(placeholders(block[key]), `${name}.${key}`).toBe(
                    placeholders(english[key])
                );
            }
        });
    }
});
