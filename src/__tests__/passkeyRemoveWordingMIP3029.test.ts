// MIP-3029: Genos has no action that signs every device out; only a password reset does that, and
// only an account with a password has one. No locale may name the missing action again.
import { describe, expect, it } from "vitest";

import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";

// The removed wording, and the word each language uses for the reset.
const LOCALES = [
    ["en", en, /sign out everywhere/i, /reset your password/],
    ["ja", ja, /サインアウトするまで/, /リセット/],
    ["zh", zh, /直到您在所有设备上退出登录/, /重置/],
    ["es", es, /cierres sesión en todas partes/i, /restablece/],
    ["fr", fr, /déconnectiez partout/i, /réinitialisez/],
    ["hi", hi, /सभी जगह से साइन आउट/, /रीसेट/],
    ["ar", ar, /تسجّل الخروج من كل مكان/, /أعد تعيين/],
] as const;

describe.each(LOCALES)("%s: the Remove passkey question", (_, catalog, removed, reset) => {
    const passkeys = catalog.security!.passkeys!;

    it("does not name an action Genos does not have", () => {
        expect(JSON.stringify(catalog.security)).not.toMatch(removed);
    });

    it("offers a password reset only to an account that has a password", () => {
        expect(passkeys.removeBody).not.toMatch(reset);
        expect(passkeys.removeBodyPassword).toMatch(reset);
        expect(passkeys.removeBodyPassword!.startsWith(passkeys.removeBody!)).toBe(true);
    });
});
