// MIP-2992: the security log words every passkey event in the app language. A row with no entry
// in `settings.developer.securityLog.actions` falls back to the server's English label, silently.
//
// PASSKEY_ACTIONS mirrors the `passkey.*` values of genos-api's `SecurityAction`
// (origin/models/common/security_event_models.py). Add a new one there to this list too.
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { SecurityEventRow } from "../components/layout/SecurityLogSection";
import { I18nProvider } from "../i18n/I18nProvider";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";
import { LOCALE_STORAGE_KEY } from "../i18n/localeSource";

const PASSKEY_ACTIONS = [
    "passkey.added",
    "passkey.removed",
    "passkey.renamed",
    "passkey.suspended",
    "passkey.resumed",
    "passkey.reauth",
];

type Catalog = {
    settings?: { developer?: { securityLog?: { actions?: Record<string, string> } } };
};
// The raw catalogs: the loader merges a missing key onto English, which would hide it.
const actionsOf = (catalog: unknown) =>
    (catalog as Catalog).settings?.developer?.securityLog?.actions ?? {};

const english = actionsOf(en);
const OTHERS = { ja, zh, es, fr, hi, ar };

describe("passkey events in the security log", () => {
    it("English lists exactly the events the API writes", () => {
        const listed = Object.keys(english).filter((key) => key.startsWith("passkey."));
        expect(listed.sort()).toEqual([...PASSKEY_ACTIONS].sort());
    });

    it.each(Object.entries(OTHERS))("%s words each one in its own language", (_name, catalog) => {
        const own = actionsOf(catalog);
        for (const action of PASSKEY_ACTIONS) {
            expect(own[action]?.trim(), action).toBeTruthy();
            expect(own[action], action).not.toBe(english[action]);
        }
    });

    afterEach(() => localStorage.removeItem(LOCALE_STORAGE_KEY));

    it("shows the Japanese wording, not the server's English label", async () => {
        localStorage.setItem(LOCALE_STORAGE_KEY, "ja");
        render(
            <I18nProvider>
                <SecurityEventRow
                    event={{
                        id: 1,
                        createdAt: "2026-12-07T10:00:00Z",
                        action: "passkey.added",
                        actionLabel: "Passkey added",
                        source: "app",
                        actorId: null,
                        actorLabel: "Ken",
                        targetType: "",
                        targetId: "",
                        targetLabel: "",
                        apiKeyId: null,
                        ip: null,
                        userAgent: "",
                        metadata: {},
                    }}
                />
            </I18nProvider>
        );
        expect(await screen.findByText("パスキーの追加")).toBeInTheDocument();
        expect(screen.queryByText("Passkey added")).not.toBeInTheDocument();
    });
});
