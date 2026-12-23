/**
 * The reminder dialog is shared by messages, comments, tasks and milestones (MIP-3331):
 * its one title must not say "message" in any locale.
 */

import { describe, expect, it } from "vitest";

import { ar } from "../i18n/locales/ar";
import { enFull } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";

const MESSAGE_WORDS = /メッセージ|消息|信息|رسالة|मेसेज|संदेश|message|mensaje/i;

describe("remindMe.title is neutral in every locale", () => {
    const locales = { en: enFull, ja, zh, ar, hi, es, fr } as const;
    for (const [code, messages] of Object.entries(locales)) {
        it(`${code}: does not mention a message`, () => {
            const title = messages.chat?.remindMe?.title;
            expect(title).toBeTruthy();
            expect(title).not.toMatch(MESSAGE_WORDS);
        });
    }
});
