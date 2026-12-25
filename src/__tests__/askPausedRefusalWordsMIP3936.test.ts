/**
 * MIP-3936: an ask refused because AI is paused for the account (429 `cost_ceiling`) or switched off
 * for the moment (503 `service_unavailable`) ends in our sentence, in each of the seven UI languages.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { loadLocale, type Locale } from "../i18n";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";
import { LOCALE_STORAGE_KEY } from "../i18n/localeSource";
import { askAgentStream } from "../services/agentApi";

const CATALOGS = { en, ja, es, fr, zh, ar, hi } as const;
const LOCALES = Object.keys(CATALOGS) as Locale[];

const REFUSALS = [
    { status: 429, category: "cost_ceiling", key: "costPaused" },
    { status: 503, category: "service_unavailable", key: "temporarilyUnavailable" },
] as const;

const refusedWith = async (status: number, category: string) => {
    vi.stubGlobal(
        "fetch",
        vi.fn(
            async () =>
                new Response(JSON.stringify({ error: "Server words.", category }), { status })
        )
    );
    const onError = vi.fn();
    await askAgentStream({
        query: "q",
        teamId: "team-1",
        accessToken: "tok",
        onError,
        onDone: vi.fn(),
        onDelta: vi.fn(),
        onToolStart: vi.fn(),
        onToolResult: vi.fn(),
        onSources: vi.fn(),
    } as never);
    return onError.mock.calls[0][0] as string;
};

describe("a paused or unavailable ask (MIP-3936)", () => {
    beforeAll(async () => {
        await Promise.all(LOCALES.map((locale) => loadLocale(locale)));
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        window.localStorage.removeItem(LOCALE_STORAGE_KEY);
    });

    for (const { status, category, key } of REFUSALS) {
        for (const locale of LOCALES) {
            it(`says ${category} in ${locale}`, async () => {
                const ours = CATALOGS[locale].services?.agent?.[key];
                expect(ours).toBeTruthy();
                if (locale !== "en") expect(ours).not.toBe(en.services.agent[key]);
                window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
                expect(await refusedWith(status, category)).toBe(ours);
            });
        }

        it(`keeps the server's words for ${category} on another status`, async () => {
            expect(await refusedWith(400, category)).toBe("Server words.");
        });
    }
});
